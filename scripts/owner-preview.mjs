// Materialise the reviewed release in a fresh directory. No database or deployment writes.
import {mkdtempSync,cpSync,symlinkSync,realpathSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
const dest=mkdtempSync(join(tmpdir(),'saqina-owner-'))
for(const path of ['package.json','package-lock.json','api','server','public','src','scripts','tests','supabase/migrations','vercel.json'])
 cpSync(path,join(dest,path),{recursive:true})
for(const path of ['api','src','public','migrations'])
 cpSync('review/owner/'+path,join(dest,path==='migrations'?'supabase/migrations':path),{recursive:true})
symlinkSync(realpathSync('node_modules'),join(dest,'node_modules'),'dir')
for(const cmd of ['run build','test'])execFileSync('npm',cmd.split(' '),{cwd:dest,stdio:'inherit'})
console.log(dest)
