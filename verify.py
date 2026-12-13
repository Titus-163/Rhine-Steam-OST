"""Windows integration test. Uses the installed player's bridge in a temporary profile."""
import ctypes as C
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit

app = Path(sys.argv[1]).resolve()
mb = app / 'resources' / 'MusicBridge'
package = Path(__file__).resolve().parent / 'dist' / 'Steam-OST-1.0.0.rhineplugin'
node = mb / 'node.exe'
dll_dir = os.add_dll_directory(str(app))
av = C.CDLL(str(app/'avformat-63.dll'))
codec = C.CDLL(str(app/'avcodec-63.dll'))
P, I, S = C.c_void_p, C.c_int, C.c_char_p

def bind(lib, name, ret, *args):
    fn = getattr(lib, name)
    fn.argtypes, fn.restype = args, ret
    return fn

avopen = bind(av,'avformat_open_input',I,C.POINTER(P),S,P,P)
info = bind(av,'avformat_find_stream_info',I,P,P)
best = bind(av,'av_find_best_stream',I,P,I,I,I,P,I)
read = bind(av,'av_read_frame',I,P,P)
seek = bind(av,'av_seek_frame',I,P,I,C.c_int64,I)
close = bind(av,'avformat_close_input',None,C.POINTER(P))
alloc = bind(codec,'av_packet_alloc',P)
free = bind(codec,'av_packet_free',None,C.POINTER(P))
unref = bind(codec,'av_packet_unref',None,P)

def probe(url,ms):
    ctx, pkt = P(), P(alloc())
    try:
        assert avopen(C.byref(ctx),url.encode(),None,None)>=0, 'open'
        assert info(ctx,None)>=0 and best(ctx,1,-1,-1,None,0)>=0, 'audio stream'
        assert read(ctx,pkt)>=0, 'packet'
        unref(pkt)
        assert seek(ctx,-1,ms*500,1)>=0, 'seek'
        assert read(ctx,pkt)>=0, 'post-seek packet'
    finally:
        free(C.byref(pkt))
        close(C.byref(ctx))

def check(url,size):
    u = urlsplit(url)
    assert u.hostname=='127.0.0.1'
    conn = http.client.HTTPConnection(u.hostname,u.port,timeout=6)
    for method,extra,h,status,length in [('HEAD','',{},200,0),('GET','',{'Range':'bytes=5-104'},206,100),
            ('GET','',{'Range':'bytes=-30'},206,30),('GET','',{'Range':f'bytes={size}-'},416,0),
            ('GET','/missing',{},404,0),('POST','',{},405,0),('GET','',{'Origin':'https://example.org'},403,0)]:
        conn.request(method,u.path+extra,headers=h)
        resp = conn.getresponse()
        assert resp.status==status and len(resp.read())==length, (method,resp.status)
    conn.close()

with tempfile.TemporaryDirectory() as tmp:
    plugins = Path(tmp)/'plugins'
    plugins.mkdir()
    stage = str(plugins/'steam')
    def control(action,**kw):
        data = dict(control='plugins.'+action,platform='windows',clientVersion='2.1.0',**kw)
        p = subprocess.run([node,mb/'plugin-control-cli.cjs'],input=json.dumps(data).encode()+b'\n',
                           stdout=subprocess.PIPE,cwd=tmp,timeout=25,check=True)
        result = json.loads(p.stdout)
        assert 'result' in result, result
        return result['result']
    control('validate',path=str(package),kind='package',stagedPath=stage)
    assert control('initialize',path=stage,requireDeclarations=True)['initialized']
    assert not control('discover',userRoot=str(plugins))['problems']
    print('Validated, initialized and registered',flush=True)
    env = dict(SystemRoot=os.environ['SystemRoot'],WINDIR=os.environ['WINDIR'],
               PATH=os.environ['SystemRoot']+'\\System32',TEMP=tmp,TMP=tmp,USERPROFILE=tmp,
               APPDATA=tmp,LOCALAPPDATA=tmp,RHINE_USER_PLUGINS=str(plugins),
               RHINE_CLIENT_VERSION='2.1.0',RHINE_PLATFORM='windows',RHINE_WINDOWS_SYSTEM_PROXY='1')
    with subprocess.Popen([node,mb/'worker.cjs'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,
                          cwd=tmp,env=env) as proc:
        def call(op,*args):
            msg = dict(id='1',route='/native/steam/'+op,params=dict(args=args),cookies={})
            proc.stdin.write(json.dumps(msg).encode()+b'\n')
            proc.stdin.flush()
            body = json.loads(proc.stdout.readline())['body']
            assert body['code']==200, body
            return body['value']
        albums = call('discover','playlists',0,'')['items']
        assert albums and call('catalog')['items'][:len(albums)]==albums
        songs, formats = [], {}
        while True:
            page = call('search','steam','song',len(songs))
            songs.extend(page['items'])
            if not page['more']: break
            assert page['rawCount']>0
        assert len({s['id'] for s in songs})==len(songs)==page['total']
        assert call('suggest','steam') and call('search','steam','album',0)['items']==albums
        assert call('songs',[songs[0]['id']])[0]==songs[0]
        assert call('artistAlbums',songs[0]['artists'][0]['id'],0)['items']
        for album in albums:
            _, tracks, ids = call('detail',album)
            assert len(tracks)==album['trackCount'] and ids==[s['id'] for s in tracks]
            track = tracks[0]
            audio = call('playback',track,'original',False)
            check(audio['url'],audio['size'])
            probe(audio['url'],track.get('duration',10000))
            print('FFmpeg read + seek OK',album['id'],len(ids),audio['format'],flush=True)
        for track in songs:
            audio = call('playback',track,'original',False)
            u = urlsplit(audio['url'])
            conn = http.client.HTTPConnection(u.hostname,u.port,timeout=5)
            conn.request('GET',u.path,headers={'Range':'bytes=0-15'})
            resp = conn.getresponse()
            assert resp.status==206 and len(resp.read())==16
            conn.close()
            fmt = audio['format']
            formats[fmt] = formats.get(fmt,0)+1
        print('All tracks byte-range OK',len(songs),formats)
        proc.stdin.close()
