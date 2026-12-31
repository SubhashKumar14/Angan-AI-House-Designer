// Run after Vite. Count unknown formats conservatively.
import {readdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'

function inventory(dir) {
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const file = join(dir,entry.name)
    if(entry.name==='.git')return [] // A linked worktree has a file here.
    if (entry.isDirectory()) {
      return ['.git','dist','node_modules'].includes(entry.name) ? [] : inventory(file)
    }
    if (file===join('public','vectors.json') || entry.name==='package-lock.json' || /\.(md|pdf|png|jpe?g|webp|glb|csv|tsv)$/i.test(file)) return []
    return [file]
  })
}
const files = inventory('.')
console.log(files.length+' functional files (limit 69)\n'+files.join('\n'))
if(files.length>69) throw Error('File budget exceeded. Obtain owner approval before expansion.')
const manifest=JSON.parse(readFileSync('package.json','utf8'))
for(const [name,version] of Object.entries({...manifest.dependencies,...manifest.devDependencies})){
  const pkg=JSON.parse(readFileSync('node_modules/'+name+'/package.json','utf8'))
  if(pkg.version!==version || pkg.license!=='MIT') throw Error('Review dependency '+name)
}
const notices=['three/LICENSE','vite/LICENSE.md'].map(path=>readFileSync('node_modules/'+path,'utf8'))
notices.push(readFileSync("docs/retrieval.md","utf8"))
writeFileSync('dist/THIRD-PARTY-NOTICES.txt',notices.join('\n\n'))
