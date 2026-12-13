'use strict';
const {scan} = require('./library.cjs');
const {createStream} = require('./stream.cjs');

function page(all,offset=0) {
    const start = Number.isSafeInteger(offset) && offset>0 ? offset : 0;
    const items = all.slice(start,start+60);
    return {items,total:all.length,rawCount:items.length,more:start+items.length<all.length};
}

function match(query) {
    const terms = String(query||'').normalize('NFKC').trim().toLowerCase().split(/\s+/);
    return item => {
        const s = ['steam ost 原声带 原声音轨',item.title,item.album,item.artist,item.albumID||item.id]
            .join(' ').normalize('NFKC').toLowerCase();
        return terms.every(t=>s.includes(t));
    };
}

function provider(load = scan) {
    let db, last = 0;
    const stream = createStream();
    return async function dispatchNative(operation,args=[]) {
        const [a,b,c] = args;
        if (!db || (['search','discover','catalog','playback','detail'].includes(operation) && Date.now()-last>30000)) {
            try { db = load(); } catch { throw Error('读取 Steam 原声带目录失败'); }
            last = Date.now();
        }
        const {songs,albums,artists,files} = db;
        const lists = {song:songs,album:albums,artist:artists,playlist:[]};
        const byArtist = id=>songs.filter(s=>s.artists[0]?.id===id);
        const empty = '没有找到已下载的 Steam 原声带，请在 Steam 中下载专辑后重试';
        switch (operation) {
            case 'search': {
                const src = lists[b||'song'];
                const result = page(Array.isArray(src) ? src.filter(match(a)) : [],c);
                if (!songs.length) result.notice = empty;
                return result;
            }
            case 'suggest':
                return [...new Set([...albums,...songs].filter(match(a)).map(t=>t.title.slice(0,200)))].slice(0,8);
            case 'discover':
                if (!songs.length) throw Error(empty);
                return page(a==='new-songs' ? songs : albums,b);
            case 'catalog':
                return {items:albums,rawCount:albums.length,total:albums.length,more:false};
            case 'songs':
                return (Array.isArray(a)?a:[]).map(id=>files.get(String(id))?.track).filter(Boolean);
            case 'artistAlbums': {
                const ids = new Set(byArtist(a).map(t=>t.albumID));
                return page(albums.filter(x=>ids.has(x.id)),b);
            }
            case 'detail': {
                const list = lists[a?.kind];
                const info = Array.isArray(list) && list.find(t=>t.id===String(a.id));
                if (!info) throw Error('此原声带或曲目已不在 Steam 库中');
                const tracks = info.kind==='album' ? songs.filter(t=>t.albumID===info.id)
                    : info.kind==='artist' ? byArtist(info.id) : [info];
                return [info,tracks,tracks.map(t=>t.id)];
            }
            case 'playback': {
                const item = files.get(String(a?.id ?? a));
                if (!item) throw Error('未找到曲目，请在 Steam 检查下载状态');
                let url;
                try { url = await stream(item); } catch { throw Error('无法读取音频或启动本机播放服务'); }
                const tier = ['flac','wav','aiff','alac'].includes(item.ext)?'lossless':'standard';
                return {url,tier,qualityId:'original',format:item.ext,type:item.ext,extName:item.ext,size:item.size};
            }
            default: throw Error('不支持该操作');
        }
    };
}
const dispatchNative = provider();
exports.create = () => ({dispatchNative});
exports.provider = provider;
