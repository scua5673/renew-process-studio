// Synthetic role and storage permissions. No production data or network.
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const assert=require('node:assert/strict');
const sql=require('node:fs').readFileSync(__dirname+'/20261222_reading_posts.sql','utf8');
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;
 create function public.ps_is_admin() returns boolean language sql stable as $$ select current_setting('test.admin')='yes' $$;
 create schema storage;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text); alter table storage.objects enable row level security;
 grant usage on schema storage to anon,authenticated;grant all on storage.objects to anon,authenticated;`);
 await db.exec(sql);
 const trashScript=suffix=>require('node:fs').readFileSync(__dirname+'/20261222_reading_trash'+suffix+'.sql','utf8');
 await db.exec(trashScript(''));
 await db.exec(trashScript(''));
 const run=async s=>(await db.query(s)).rows;
 const role=async (r,isAdmin=false)=>db.exec("reset role; set test.admin='"+(isAdmin?'yes':'no')+"'; set role "+r);
 const feed=async()=> (await run('select ps_reading_feed() as value'))[0].value;
 const file='11111111-2222-4333-8444-555555555555.mp3';
 const upload="insert into storage.objects values('ps-reading-audio','"+file+"')";
 const insert="insert into ps_reading_posts(title,body,audio_path,seconds) values ('Title','Body','"+file+"',123) returning number";
 const edit="update ps_reading_posts set hidden=true where number=8 and revision=1 returning number";
 const media=()=>run('select name from storage.objects');
 for(const r of ['anon','authenticated']){
   await role(r);assert.equal((await feed()).admin,false);assert.equal((await feed()).posts.length,7);
   await assert.rejects(run(upload));await assert.rejects(run(insert));
   if(r==='anon')await assert.rejects(run(edit));else assert.deepEqual(await run(edit),[]);
 }
 await role('authenticated',true);assert.equal((await feed()).admin,true);
 await run(upload);assert.equal((await media()).length,1);
 assert.equal((await run(insert))[0].number>=8,true);
 const n=(await feed()).posts[0].number;
 for(const r of ['anon','authenticated']){
   await role(r);assert.equal((await feed()).posts.length,8);assert.equal((await media()).length,1);
   await assert.rejects(run('delete from ps_reading_posts'));
 }
 await role('authenticated',true);
 const hide=edit.replace('number=8','number='+n);
 assert.equal((await run(hide)).length,1);assert.equal((await run(hide)).length,0);
 assert.equal((await feed()).posts[0].revision,2);
 for(const r of ['anon','authenticated']){
   await role(r);assert.equal((await feed()).posts.length,7);
   assert.deepEqual(await media(),[]);assert.deepEqual(await run('select body from ps_reading_posts where number='+n),[]);
 }
 await role('authenticated',true);
 await run('update ps_reading_posts set hidden=false where number='+n);
 await run("insert into ps_reading_posts(title,body) values ('Read only','Text')");
 await assert.rejects(run("update ps_reading_posts set source_url='javascript:void(0)'"));
 await assert.rejects(run("insert into ps_reading_posts(title) values ('Incomplete')"));
 await assert.rejects(run("update ps_reading_posts set audio_path='aaaaaaaa-2222-4333-8444-555555555555.wav',seconds=30 where number=1"));
 await role('anon');assert.equal((await feed()).posts.length,9);
 const trash=()=>run('select number,title,revision from ps_reading_posts where deleted_at is not null order by deleted_at desc');
 const change=(rev,restore=false)=>"update ps_reading_posts set hidden=true,deleted_at="+(restore?"null":"'now'")+" where number="+n+" and revision="+rev+" returning number";
 await assert.rejects(run(change(3)));
 await role('authenticated');
 assert.deepEqual(await run(change(3)),[]);
 await role('authenticated',true);
 await assert.rejects(run("update ps_reading_posts set deleted_at=now() where number="+n));
 assert.deepEqual(await run(change(3)),[{number:n}]);
 assert.deepEqual(await run(change(3)),[]);
 assert.equal((await feed()).posts.length,8);
 assert.deepEqual(await trash(),[{number:n,title:'Title',revision:4}]);
 await assert.rejects(run("update ps_reading_posts set hidden=false where number="+n));
 for(const r of ['anon','authenticated']){
   await role(r);
   assert.deepEqual(await trash(),[]);
   assert.deepEqual(await media(),[]);
   assert.deepEqual(await run('select body from ps_reading_posts where number='+n),[]);
   if(r==='anon')await assert.rejects(run(change(4,true)));else assert.deepEqual(await run(change(4,true)),[]);
 }
 await role('authenticated',true);
 assert.deepEqual(await run(change(4,true)),[{number:n}]);
 assert.deepEqual(await trash(),[]);
 assert.equal((await feed()).posts.find(p=>p.number===n).hidden,true);
 await role('anon'); assert.equal((await feed()).posts.length,8); assert.deepEqual(await media(),[]);
 await role('authenticated',true);
 await run("update ps_reading_posts set hidden=false where number="+n);
 await role('anon');assert.equal((await feed()).posts.length,9);assert.equal((await media()).length,1);
 await db.exec('reset role');await db.exec(trashScript('.rollback'));
 await role('authenticated',true);await assert.rejects(run(change(6)));
 await db.close();console.log('Reading posts: public, member, admin, signed media access, stale edit and restore passed');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
