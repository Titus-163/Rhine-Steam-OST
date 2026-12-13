'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {scan} = require('./steam-ost/library.cjs');
const {provider} = require('./steam-ost/plugin.cjs');
const {range} = require('./steam-ost/stream.cjs');

test('single HTTP ranges',()=>{
    assert.deepEqual(range(undefined,8),[0,7]);
    assert.deepEqual(range('bytes=4-',8),[4,7]);
    assert.deepEqual(range('bytes=-3',8),[5,7]);
    assert.deepEqual(range('bytes=1-99',8),[1,7]);
    for (const x of ['bytes=-','bytes=4-1','bytes=-0','bytes=8-','bytes=0-1,3-4','xyz']) assert.equal(range(x,8),null);
});

test('empty library',async()=>{
    const call=provider(()=>scan(''));
    assert.equal((await call('search',['steam','song',0])).total,0);
    await assert.rejects(call('playback',[{id:'unknown'}]));
    await assert.rejects(call('discover',['playlists',0]));
});

test('Windows library folders, editions, paging, metadata fallback and removed file', {skip:process.platform!=='win32'},async t=>{
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ost-test-'));
    t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
    const put=(file,value='0123456789')=>{
        const p=path.join(tmp,file);
        fs.mkdirSync(path.dirname(p),{recursive:true});
        fs.writeFileSync(p,value);
        return p;
    };
    const lib=path.join(tmp,'二号库');
    put('steamapps/libraryfolders.vdf','"libraryfolders" { "1" { "path" '+JSON.stringify(lib)+' } }');
    put('steamapps/music/Game/Disc 1/01 Theme.wav');
    put('steamapps/music/Game/Disc 2/01 Theme.wav');
    put('steamapps/common/Game/voice.mp3');
    put('二号库/steamapps/appmanifest_123.acf','"name" "测试 OST"\n"installdir" "专辑"');
    const base='二号库/steamapps/music/专辑/';
    for (let i=1;i<=61;i++) put(base+'mp3/'+i+'_月光.mp3');
    const first=put(base+'FLAC/1_月光.flac');
    const db=scan(tmp), call=provider(()=>db);
    assert.equal(db.songs.length,63);
    assert.equal(db.albums.length,2);
    const result=await call('search',['测试','album',0]);
    assert.equal(result.items[0].id,'123');
    const [album,tracks]=await call('detail',[result.items[0]]);
    assert.equal(album.trackCount,61);
    assert.equal(tracks[0].title,'月光');
    assert.equal(db.files.get(tracks[0].id).ext,'flac');
    assert.equal((await call('search',['月光','song',60])).rawCount,1);
    assert.equal((await call('search',['月光','song',61])).more,false);
    assert.equal((await call('discover',['new-songs',0])).more,true);
    assert.equal((await call('discover',['playlists',0])).items.length,2);
    const audio=await call('playback',[tracks[0]]);
    assert.equal(audio.tier,'lossless');
    const request=()=>fetch(audio.url,{headers:{Range:'bytes=1-4'}});
    assert.equal(await (await request()).text(),'1234');
    fs.unlinkSync(first);
    assert.equal((await request()).status,404);
    await assert.rejects(call('playback',[tracks[0]]));
    assert.equal(scan(tmp).files.get(tracks[0].id).ext,'mp3');
});
