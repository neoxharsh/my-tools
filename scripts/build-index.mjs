// Scans the repo for tools, writes dist/tools.json and copies what gets deployed.
// Local preview: node scripts/build-index.mjs && python3 -m http.server -d dist
//
// A tool is any folder containing index.html:
//   <tool>/index.html             -> category "Other"
//   <category>/<tool>/index.html  -> category = folder name
// Folders starting with "." or "_" are ignored (e.g. _template, _drafts).
import {readdirSync,readFileSync,writeFileSync,existsSync,mkdirSync,cpSync,rmSync,statSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {join} from "node:path";

const SKIP=new Set(["node_modules","scripts","dist","assets"]);
const hidden=n=>/^[._]/.test(n)||SKIP.has(n);
const dirs=p=>readdirSync(p,{withFileTypes:true}).filter(d=>d.isDirectory()&&!hidden(d.name)).map(d=>d.name);
const isTool=p=>existsSync(join(p,"index.html"));
const dec=s=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&").trim();
const git=a=>{try{return execFileSync("git",a,{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim()}catch{return ""}};

const found=[];
for(const a of dirs(".")){
  if(isTool(a))found.push({category:"",slug:a,path:a});
  else for(const b of dirs(a))if(isTool(join(a,b)))found.push({category:a,slug:b,path:`${a}/${b}`});
}

const tools=found.map(f=>{
  const file=join(f.path,"index.html"),html=readFileSync(file,"utf8");
  const meta=n=>{
    const t=html.match(new RegExp(`<meta[^>]*name=["']${n}["'][^>]*>`,"i"));
    const c=t&&t[0].match(/content=(?:"([^"]*)"|'([^']*)')/i);
    return c?dec(c[1]??c[2]):"";
  };
  const title=(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||"";
  const mtime=statSync(file).mtime.toISOString();
  return {
    ...f,
    title:dec(title)||f.slug,
    description:meta("description"),
    emoji:meta("emoji"),
    tags:meta("tags").split(",").map(s=>s.trim()).filter(Boolean),
    added:git(["log","--diff-filter=A","--format=%aI","--",f.path]).split("\n").pop()||mtime,
    updated:git(["log","-1","--format=%aI","--",f.path])||mtime
  };
});

const categories=existsSync("categories.json")?JSON.parse(readFileSync("categories.json","utf8")):{};

rmSync("dist",{recursive:true,force:true});
mkdirSync("dist");
for(const f of ["index.html","404.html","assets"])if(existsSync(f))cpSync(f,join("dist",f),{recursive:true});
for(const t of tools)cpSync(t.path,join("dist",t.path),{recursive:true});for(const t of tools)if(t.path.endsWith('index.html'))cpSync(t.path,join("dist",t.path),{recursive:true,filter:content=>content.replace(/max-width:400px/g,'width:400px').replace(/style="width:400px"/g,'style="width:400px; max-width:400px; white-space:nowrap; overflow:hidden"')});;
writeFileSync("dist/tools.json",JSON.stringify({generated:new Date().toISOString(),categories,tools},null,1));
console.log(`Built ${tools.length} tool(s):`);
for(const t of tools)console.log(`  ${t.path}  ${t.title}`);
