// Rebuild a portable copy with all assets inline, including the 3D textures.
// The output sits next to the site folder. No network or build tools needed.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, "docs");
const read = file=>fs.readFileSync(path.join(root,file.split("?")[0]),"utf8");
const as64 = file=>fs.readFileSync(path.join(root,file)).toString("base64");
const uri = (file,mime)=>"data:"+mime+";base64,"+as64(file);
let html=read("index.html")
  .replace(/(="[^"]+\.svg)\?v=\d+"/g,'$1"')
  .replace(/<link rel="preload"[^>]+>/g,"")
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,file)=>"<style>"+read(file)+"</style>");
for(const [file,mime] of Object.entries({
  "assets/newsreader.woff2":"font/woff2",
  "assets/inter-latin.woff2":"font/woff2",
  "assets/earth.png":"image/png",
  "assets/satellite.svg":"image/svg+xml",
  "assets/wordmark.svg":"image/svg+xml",
  "mark.svg":"image/svg+xml"
})) html=html.replaceAll(file,uri(file,mime));
const maps={};
for(const name of ["day","night","clouds"])maps[name]=uri("maps/"+name+".jpg","image/jpeg");
const attachments={};
for(const [file,mime] of Object.entries({
  "orbitlab-report.pdf":"application/pdf",
  "study.csv":"text/csv",
  "assets/Newsreader-LICENSE.txt":"text/plain;charset=utf-8",
  "assets/Inter-LICENSE.txt":"text/plain;charset=utf-8",
  "assets/Three-LICENSE.txt":"text/plain;charset=utf-8",
  "maps/credits.txt":"text/plain;charset=utf-8"
})) attachments[file]={data:as64(file),mime};
const setup=`<script>
const localMaps=${JSON.stringify(maps)};
for(const [file,{data,mime}] of Object.entries(${JSON.stringify(attachments)})){
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),v=>v.charCodeAt(0))],{type:mime}));
  for(const a of document.links){
    if(a.getAttribute("href")===file){
      a.href=url;
      if(a.hasAttribute("download"))a.download=file;
      if(file.endsWith(".txt")){a.target="_blank";a.rel="noopener";}
    }
  }
}
</script>`;
html=html.replace('<script src="model.js">',()=>setup+'<script src="model.js">');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,file)=>{
  const js=read(file).replace('"maps/"+name+".jpg"','localMaps[name]').replace(/<\/script/gi,'<\\/script');
  return "<script>\n"+js+"\n</script>";
});
if(html.includes('<script src=')||html.includes('loader.load("maps/')||html.includes('href="mark.svg')||html.includes('src="assets/wordmark.svg'))throw Error("Missing offline resource");
const output=path.join(__dirname,"OrbitLab 3D.html");
fs.writeFileSync(output,html);
console.log("Portable site written:",output,Buffer.byteLength(html),"bytes");
