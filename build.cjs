'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const src = path.join(__dirname,'steam-ost');
const root = path.resolve(process.argv[2] || '.inspect/rmd');
const sdk = require(path.join(root,'MusicBridge/plugin-package.cjs'));
const manifestPath = path.join(src,'manifest.json');
const m = JSON.parse(fs.readFileSync(manifestPath,'utf8'));
function digest(name) {
    const data = fs.readFileSync(path.join(src,name));
    return {size:data.length,sha256:createHash('sha256').update(data).digest('hex')};
}
m.entry = {file:'plugin.cjs',...digest('plugin.cjs')};
m.files = ['library.cjs','stream.cjs','tags.cjs'].map(name=>({path:name,...digest(name)}));
fs.writeFileSync(manifestPath,JSON.stringify(m,null,2)+'\n');
fs.mkdirSync(path.join(__dirname,'dist'),{recursive:true});
const dst = path.join(__dirname,'dist','Steam-OST-'+m.version+'.rhineplugin');
sdk.packPlugin(src,dst).then(()=>console.log('Verified:',dst)).catch(e=>{console.error(e);process.exitCode=1;});
