'use strict';
// Read bounded tag/header segments only. Never decode or copy embedded artwork.
const fs = require('node:fs');
const syncInt = (b, i) => (b[i]<<21) + (b[i+1]<<14) + (b[i+2]<<7) + b[i+3];
const clean = s => s.split('\0')[0].replace(/[\x00-\x1f]/g, ' ').trim().slice(0,240);

function decode(b) {
    const n = b[0];
    const data = b.subarray(1);
    return clean(new TextDecoder(n === 3 ? 'utf-8' : n === 0 ? 'windows-1252' :
        n === 2 || data[0] === 0xfe ? 'utf-16be' : 'utf-16le').decode(data));
}

function readId3(read, out, pos = 0) {
    const h = read(pos,10);
    if (h.toString('ascii',0,3) !== 'ID3' || h.length < 10) return pos;
    const end = pos + 10 + syncInt(h,6);
    let p = pos + 10;
    if (h[5] & 64) {
        const x = read(p,4);
        p += h[3] === 4 ? syncInt(x,0) : x.readUInt32BE() + 4;
    }
    const map = {TIT2:'title', TPE1:'artist', TPE2:'albumArtist', TRCK:'track', TPOS:'disc'};
    for (let i=0; i<256 && p+10<=end; i++) {
        const frame = read(p,10);
        const name = frame.toString('ascii',0,4);
        if (!/^[A-Z0-9]{4}$/.test(name)) break;
        const size = h[3] === 4 ? syncInt(frame,4) : frame.readUInt32BE(4);
        p += 10;
        if (size < 1 || p+size > end) break;
        if (map[name] && size <= 8192) out[map[name]] = decode(read(p,size));
        p += size;
    }
    return end + (h[3]===4 && (h[5]&16) ? 10 : 0);
}

function flac(read, out, p) {
    if (read(p,4).toString() !== 'fLaC') return;
    p += 4;
    for (let i=0;i<100;i++) {
        const h = read(p,4), n = h.readUIntBE(1,3), type = h[0]&127;
        p += 4;
        if (type === 0 && n === 34) {
            const b = read(p,n);
            const rate = b.readUIntBE(10,3) >>> 4;
            const samples = (b[13]&15) * 2**32 + b.readUInt32BE(14);
            if (rate) out.duration = Math.round(1000 * samples / rate);
        }
        if (type === 4) {
            const b = read(p,Math.min(n,65536));
            let j = b.readUInt32LE() + 4;
            const count = Math.min(b.readUInt32LE(j),256);
            j += 4;
            for (let k=0;k<count && j+4<=b.length;k++) {
                const len = b.readUInt32LE(j);
                j += 4;
                if (j+len>b.length) break;
                const item = b.toString('utf8',j,j+len), eq = item.indexOf('=');
                const key = {TITLE:'title', ARTIST:'artist', ALBUMARTIST:'albumArtist',
                    DISCNUMBER:'disc',TRACKNUMBER:'track'}[item.slice(0,eq).toUpperCase()];
                if (key) out[key] = clean(item.slice(eq+1));
                j += len;
            }
            return;
        }
        if (h[0]&128) return;
        p += n;
    }
}

function wave(read, out, size) {
    let p = 12, rate;
    for (let i=0;i<100 && p+8<=size;i++) {
        const h = read(p,8), type = h.toString('ascii',0,4), n = h.readUInt32LE(4);
        p += 8;
        if (type === 'fmt ') rate = read(p,12).readUInt32LE(8);
        if (type === 'data' && rate) out.duration = Math.round(1000*Math.min(n,size-p)/rate);
        if (type.toLowerCase()==='id3 ') readId3(read,out,p);
        if (type === 'LIST') {
            const b = read(p,Math.min(n,32768));
            if (b.toString('ascii',0,4)==='INFO') {
                for (let j=4;j+8<=b.length;) {
                    const key = {INAM:'title',IART:'artist',ITRK:'track'}[b.toString('ascii',j,j+4)];
                    const len = b.readUInt32LE(j+4);
                    if (key) out[key] = clean(b.toString('utf8',j+8,j+8+len));
                    j += 8+len+(len&1);
                }
            }
        }
        p += n+(n&1);
    }
}

function mp3(read, out, size, pos) {
    const b = read(pos,8192);
    for (let i=0;i+44<b.length;i++) {
        if (b[i]!==255 || (b[i+1]&254)!==250) continue;
        const rate = [44100,48000,32000][(b[i+2]>>2)&3];
        const kbps = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320][b[i+2]>>4];
        if (!rate || !kbps) continue;
        const x = i + ((b[i+3]>>6)===3 ? 21 : 36);
        const frames = /^(Xing|Info)$/.test(b.toString('ascii',x,x+4)) && b[x+7]&1 ? b.readUInt32BE(x+8) : 0;
        out.duration = Math.round(frames ? frames*1152000/rate : (size-pos-i)*8/kbps);
        return;
    }
}

module.exports = function tags(file, ext, size) {
    const out = {};
    let fd;
    try {
        fd = fs.openSync(file,'r');
        const read = (pos,n) => {
            const b = Buffer.alloc(n);
            return b.subarray(0,fs.readSync(fd,b,0,n,pos));
        };
        if (ext === 'wav') wave(read,out,size);
        if (ext === 'mp3') mp3(read,out,size,readId3(read,out));
        if (ext === 'flac') flac(read,out,readId3(read,out));
    } catch { /* Damaged or unavailable tags fall back to the filename. */ }
    finally { if (fd !== undefined) fs.closeSync(fd); }
    if (!Number.isSafeInteger(out.duration) || out.duration<=0 || out.duration>86400000) delete out.duration;
    return out;
};
