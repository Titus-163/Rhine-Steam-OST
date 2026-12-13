'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const {pipeline} = require('node:stream');
const types = {mp3:'audio/mpeg',flac:'audio/flac',wav:'audio/wav',ogg:'audio/ogg',opus:'audio/ogg',
    aac:'audio/aac',m4a:'audio/mp4',alac:'audio/mp4',aiff:'audio/aiff'};

function range(s,size) {
    if (s===undefined) return [0,size-1];
    const m = /^bytes=(\d*)-(\d*)$/i.exec(s);
    if (!m || !(m[1] || m[2])) return null;
    const start = m[1] ? Number(m[1]) : Math.max(0,size-Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]),size-1) : size-1;
    return start<=end && start>=0 && start<size ? [start,end] : null;
}

function safeFile(item) {
    const base = fs.realpathSync.native(item.base);
    const file = fs.realpathSync.native(item.file);
    const rel = path.relative(base,file);
    if (!rel || rel.startsWith('..'+path.sep) || path.isAbsolute(rel) ||
        path.extname(file).toLowerCase()!=='.'+item.ext) throw Error('文件位置已改变');
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.size!==item.size) throw Error('文件已改变');
    return file;
}

// Capability URLs are generated per track. No request path is used as a filesystem path.
function createStream() {
    const routes = new Map();
    let ready;
    const server = http.createServer((req,res)=>{
        const fail = (status,h={})=>res.writeHead(status,{'Content-Length':0,...h}).end();
        if (req.headers.host!=='127.0.0.1:'+server.address().port || req.headers.origin) return fail(403);
        if (!['GET','HEAD'].includes(req.method)) return fail(405,{Allow:'GET, HEAD'});
        const item = routes.get(req.url);
        if (!item) return fail(404);
        let file;
        try { file = safeFile(item); } catch { return fail(404); }
        const bytes = range(req.headers.range,item.size);
        if (!bytes) return fail(416,{'Content-Range':'bytes */'+item.size});
        const [start,end] = bytes;
        const headers = {'Accept-Ranges':'bytes','Content-Type':types[item.ext],
            'Content-Length':end-start+1,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
        if (req.headers.range) headers['Content-Range']='bytes '+start+'-'+end+'/'+item.size;
        res.writeHead(req.headers.range ? 206 : 200, headers);
        if (req.method==='HEAD') return res.end();
        pipeline(fs.createReadStream(file,{start,end}),res,()=>{});
    });
    server.maxConnections = 32;
    return async item=>{
        safeFile(item);
        if (!ready) ready = new Promise((resolve,reject)=>{
            server.once('error',reject);
            server.listen(0,'127.0.0.1',()=>{
                server.unref();
                resolve('http://127.0.0.1:'+server.address().port);
            });
        });
        const address = await ready;
        const route = '/'+randomBytes(24).toString('hex')+'.'+item.ext;
        routes.set(route,item);
        if (routes.size>128) routes.delete(routes.keys().next().value);
        return address+route;
    };
}
module.exports = {createStream,range};
