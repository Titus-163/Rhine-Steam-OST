'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const tags = require('./tags.cjs');
const hash = s => createHash('sha256').update(s).digest('hex').slice(0,24);
const formats = ['flac','wav','aiff','alac','m4a','opus','ogg','mp3','aac'];
const byName = new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'}).compare;
const norm = s => s.normalize('NFKC').toLowerCase();
const local = p => /^[a-z]:[\\/]/i.test(p);
const list = p => { try { return fs.readdirSync(p,{withFileTypes:true}); } catch { return []; } };
function text(file) {
    try {
        const st = fs.lstatSync(file);
        if (st.isFile() && st.size<=4194304) return fs.readFileSync(file,'utf8');
    } catch {}
    return '';
}

function steamRoot() {
    const reg = path.join(process.env.SystemRoot || 'C:\\Windows','System32','reg.exe');
    for (const [key,name] of [['HKCU\\Software\\Valve\\Steam','SteamPath'],
        ['HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam','InstallPath'],['HKLM\\SOFTWARE\\Valve\\Steam','InstallPath']]) {
        try {
            const data = execFileSync(reg,['query',key,'/v',name],{windowsHide:true,timeout:1500,stdio:['ignore','pipe','ignore']});
            for (const enc of ['utf-8','gbk']) {
                const p = new TextDecoder(enc).decode(data).match(/REG_SZ\s+([^\r\n]+)/i)?.[1]?.trim();
                if (p && local(p) && fs.existsSync(path.join(p,'steamapps'))) return path.resolve(p);
            }
        } catch {}
    }
    return ['C:\\Program Files (x86)\\Steam','C:\\Steam'].find(p=>fs.existsSync(path.join(p,'steamapps')));
}

function libraries(root) {
    const vdf = text(path.join(root,'steamapps','libraryfolders.vdf')) || text(path.join(root,'config','libraryfolders.vdf'));
    const paths = new Map([[norm(path.resolve(root)),path.resolve(root)]]);
    for (const m of vdf.matchAll(/"(?:path|\d+)"\s*"([^"]+)"/gi)) {
        const s = m[1].replaceAll('\\\\','\\');
        if (local(s)) paths.set(norm(path.resolve(s)),path.resolve(s));
    }
    return [...paths.values()];
}

function manifests(apps) {
    const map = new Map();
    for (const e of list(apps)) {
        const id = /^appmanifest_(\d+)\.acf$/i.exec(e.name)?.[1];
        if (!id || !e.isFile()) continue;
        const acf = text(path.join(apps,e.name));
        const dir = /"installdir"\s*"([^"]+)"/i.exec(acf)?.[1];
        const title = /"name"\s*"([^"]+)"/i.exec(acf)?.[1];
        if (dir && title) map.set(norm(dir),{id,title:title.slice(0,440)});
    }
    return map;
}

function artwork(root,id) {
    if (!id) return '';
    const base = path.join(root,'appcache','librarycache',id);
    const prefix = 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'+id+'/';
    const dirs = list(base).filter(e=>e.isDirectory() && /^[0-9a-f]{40}$/i.test(e.name));
    for (const name of ['header_schinese.jpg','header.jpg']) {
        const sub = dirs.find(e=>fs.existsSync(path.join(base,e.name,name)));
        if (sub) return prefix+sub.name+'/'+name;
        if (fs.existsSync(path.join(base,name))) return prefix+name;
    }
    return prefix+'header.jpg';
}

function filesFor(album) {
    const groups = new Map();
    function walk(dir,parts,depth) {
        if (depth>12) return;
        for (const e of list(dir)) {
            const file = path.join(dir,e.name);
            if (e.isDirectory()) {
                const fmt = /^(?:(?:hi[- ]?res|lossless|mp3|flac|wav|ogg|aac|m4a|opus|alac|aiff)(?:[\s_-]+(?:\d+(?:kbps|bit)?|files|audio))?)$/i.test(e.name);
                walk(file,fmt ? parts : [...parts,e.name],depth+1);
            } else if (e.isFile()) {
                const suffix = path.extname(e.name);
                const ext = suffix.slice(1).toLowerCase();
                if (!formats.includes(ext)) continue;
                const stem = path.basename(e.name,suffix);
                const key = norm([...parts,stem].join('/'));
                const old = groups.get(key);
                if (old && formats.indexOf(old.ext)<=formats.indexOf(ext)) continue;
                try {
                    const st = fs.lstatSync(file);
                    if (st.isFile() && st.size>0) groups.set(key,{file,ext,size:st.size,stem,key,group:parts.join('/')});
                } catch {}
            }
        }
    }
    walk(album,[],0);
    return [...groups.values()];
}

function entity(kind,id,title,artist,cover) {
    const name = artist.slice(0,240);
    return {provider:'steam',kind,id,key:'steam:'+kind+':'+id,title:title.slice(0,500),artist:name,
        artists:name?[{id:hash(norm(name)),name}]:[],cover};
}

function scan(root = steamRoot()) {
    const songs = [], albums = [], files = new Map(), artists = new Map(), seen = new Set();
    if (root) for (const lib of libraries(root)) {
        const apps = path.join(lib,'steamapps'), music = path.join(apps,'music');
        const dirs = list(music).filter(e=>e.isDirectory()).sort((a,b)=>byName(a.name,b.name));
        if (!dirs.length) continue;
        const byDir = manifests(apps);
        for (const dir of dirs) {
            const folder = path.join(music,dir.name), app = byDir.get(norm(dir.name));
            const id = app?.id || hash(norm(folder)), album = app?.title || dir.name.replaceAll('_',' ');
            if (seen.has(id)) continue;
            const rows = filesFor(folder);
            if (!rows.length) continue;
            seen.add(id);
            const cover = artwork(root,app?.id);
            let commonArtist = '';
            for (const r of rows) {
                r.tags = tags(r.file,r.ext,r.size);
                const prefix = r.stem.match(/^(.+?) - .+? - (?=\d+[ ._-])/);
                r.fallback = r.stem.slice(prefix?.[0].length || 0);
                r.number = parseInt(r.tags.track || r.fallback,10) || 0;
                r.artist = r.tags.artist || r.tags.albumArtist || prefix?.[1] || '';
                commonArtist ||= r.tags.albumArtist;
            }
            const names = new Set(rows.map(x=>x.artist).filter(Boolean));
            commonArtist ||= names.size>1 ? 'Various Artists' : [...names][0] || '未知艺术家';
            const a = entity('album',id,album,commonArtist,cover);
            a.trackCount = rows.length;
            albums.push(a);
            rows.sort((a,b)=>byName(a.group,b.group) || (parseInt(a.tags.disc)||1)-(parseInt(b.tags.disc)||1)
                || a.number-b.number || byName(a.stem,b.stem));
            for (const r of rows) {
                const title = r.tags.title || r.fallback.replace(/^\d{1,4}[ ._-]+/,'').replaceAll('_',' ').trim() || r.stem;
                const track = entity('song',hash(id+'/'+r.key),title,r.artist || commonArtist,cover);
                track.albumID = id;
                track.album = album;
                if (r.tags.duration) track.duration = r.tags.duration;
                songs.push(track);
                const ref = track.artists[0];
                if (!artists.has(ref.id)) artists.set(ref.id,entity('artist',ref.id,ref.name,ref.name,cover));
                files.set(track.id,{file:r.file,base:music,ext:r.ext,size:r.size,track});
            }
        }
    }
    return {songs,albums,artists:[...artists.values()],files};
}
module.exports = {scan,steamRoot,libraries};
