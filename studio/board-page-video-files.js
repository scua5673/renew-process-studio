async function exportSeparatePageVideos(pages,options){
  const files=[];
  for(const page of pages){
    const file=await exportVideo(Object.assign({},options,{
      frames:animPagesSequence([page]),pageMode:true,pageN:1,collectFile:true,
      fileBase:(page.i+1)+" - "+page.name
    }));
    if(!file)break;
    files.push(file);
  }
  if(!files.length)return;
  const dialog=document.createElement("dialog");
  dialog.style.cssText="max-width:90vw;max-height:85vh;overflow:auto;padding:20px;border:0;border-radius:16px";
  const title=document.createElement("h3");
  title.textContent="완성된 영상 "+files.length+" / "+pages.length;
  dialog.appendChild(title);
  const urls=files.map(function(file){
    const link=document.createElement("a");
    link.href=URL.createObjectURL(file.blob);
    link.download=file.name;
    link.textContent=file.name+" 내려받기";
    link.style.cssText="display:block;padding:8px 0;overflow-wrap:anywhere";
    dialog.appendChild(link);
    return link.href;
  });
  const done=document.createElement("button");
  done.textContent="닫기";
  done.onclick=function(){dialog.close();};
  dialog.appendChild(done);
  dialog.onclose=function(){
    dialog.remove();
    setTimeout(function(){urls.forEach(url=>URL.revokeObjectURL(url));},8000);
  };
  document.body.appendChild(dialog);
  dialog.showModal();
}
