/* 읽고 듣기 · The server grants read and write access. No HTML from the editor is trusted. */
(function (root) {
  'use strict';
  const bucket = 'ps-reading-audio';
  const mime = {m4a:'audio/mp4', mp3:'audio/mpeg', wav:'audio/wav'};
  function sourceUrl(raw) {
    try {
      const url = new URL(raw);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch (_) { return ''; }
    return '';
  }
  function renderText(host, text) {
    host.replaceChildren();
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const heading = /^##\s+/.test(line);
      const block = document.createElement(heading ? 'h4' : 'p');
      block.textContent = heading ? line.replace(/^##\s+/, '') : line;
      host.append(block);
    }
  }
  function create({base, headers, session, refresh}) {
    let editor, owner, generation = 0, sending = false;
    const account = () => session()?.uid || '';
    async function api(path, method, body, options = {}) {
      const auth = session();
      if (options.write && (!owner || auth?.uid !== owner || !auth.at)) throw Error('login');
      const h = headers(auth?.at);
      if (options.type) h['Content-Type'] = options.type;
      if (options.returnRow) h.Prefer = 'return=representation';
      const r = await root.fetch(base()+path, {method, headers:h, cache:'no-store',
        redirect:'error', signal:AbortSignal.timeout(options.type ? 180000 : 18000),
        body:options.type ? body : body ? JSON.stringify(body) : undefined});
      if (r.status===401 || r.status===403) throw Error('login');
      if (!r.ok) throw Error(options.type ? 'upload' : 'request');
      return r.json();
    }
    async function feed() {
      const data = await api('/rest/v1/rpc/ps_reading_feed','POST',{});
      if (!Array.isArray(data?.posts)) throw Error('catalog');
      return data;
    }
    async function article(post) {
      const rows = await api('/rest/v1/ps_reading_posts?select=body&number=eq.'+post.number+'&revision=eq.'+post.revision,'GET');
      if (typeof rows[0]?.body !== 'string') throw Error('stale');
      return rows[0].body;
    }
    async function audioUrl(file) {
      if (!/^[a-f0-9-]{36}\.(m4a|mp3|wav)$/.test(file)) throw Error('file');
      const path = '/object/sign/'+bucket+'/'+file;
      const data = await api('/storage/v1'+path,'POST',{expiresIn:3600});
      if (!data.signedURL?.startsWith(path+'?')) throw Error('media');
      return base()+'/storage/v1'+data.signedURL;
    }
    function close() {
      generation++;
      editor?.close();
      editor?.remove();
      editor = owner = null;
      sending = false;
    }
    function open(post, initialText = '') {
      close();
      owner = account();
      if (!owner) return;
      const token = generation;
      const dialog = editor = document.createElement('dialog');
      dialog.className = 'reading-editor';
      dialog.setAttribute('aria-labelledby','readingHeading');
      dialog.innerHTML = [
        '<form><header><h2 id="readingHeading"></h2><button type="button" data-cancel aria-label="닫기">×</button></header>',
        '<div class="reading-fields">',
        '<label>제목<input name="title" required maxlength="140" autofocus placeholder="독자가 궁금해할 제목을 적어 주세요"></label>',
        '<div class="reading-pair"><label>시리즈·인물<input name="speaker" maxlength="60" placeholder="예) JFA 드림 로드"></label>',
        '<label>주제<input name="topic" maxlength="50" placeholder="예) 유소년 육성"></label></div>',
        '<label>본문<textarea name="body" required maxlength="60000" rows="10" placeholder="본문을 붙여 넣으세요. 소제목은 ## 뒤에 한 칸 띄워 써 주세요."></textarea></label>',
        '<label>원본 링크<input type="url" name="source_url" maxlength="2048" placeholder="https://" autocomplete="off"></label>',
        '<p>누구나 볼 수 있는 원문이나 영상 주소를 넣으세요.</p>',
        '<label>오디오 첨부<input name="audio" type="file" accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/wav"></label>',
        '<p data-file-info></p><audio controls hidden preload="metadata"></audio></div>',
        '<section class="reading-preview podcast-read-body" hidden></section>',
        '<p role="status"></p><footer><button type="button" data-preview>미리보기</button>',
        '<button class="reading-submit" type="submit"></button></footer></form>'
      ].join('');
      document.body.append(dialog);
      const find = selector => dialog.querySelector(selector);
      const form = find('form'), fields = form.elements, audio = find('audio');
      const main = find('.reading-fields'), preview = find('.reading-preview');
      const status = find('[role=status]'), submit = find('[type=submit]');
      find('h2').textContent = post ? '글 수정' : '읽고 듣기 글쓰기';
      const label = post ? '수정 저장' : '게시하기';
      submit.textContent = label;
      for (const k of ['title','speaker','topic','source_url']) fields[k].value = post?.[k] || '';
      fields.body.value = initialText;
      find('[data-file-info]').textContent = (post?.hasAudio ? '새 파일을 고르면 기존 음원을 교체합니다.' :
        '음원 없이 글만 먼저 올릴 수 있어요.')+' MP3 · M4A · WAV · 50MB';
      let objectUrl, file, uploaded;
      dialog.addEventListener('close', () => { audio.pause(); if (objectUrl) URL.revokeObjectURL(objectUrl); });
      const cancel = () => {
        if (!sending && (!dirty || confirm('저장하지 않은 내용을 닫을까요?'))) close();
      };
      let dirty = false;
      form.oninput = () => { dirty=true; };
      dialog.oncancel = e => {e.preventDefault(); cancel();};
      find('[data-cancel]').onclick = cancel;
      fields.audio.onchange = () => {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        file = fields.audio.files[0];
        uploaded = null;
        audio.hidden = true;
        audio.removeAttribute('src');
        status.textContent = '';
        if (!file) return;
        if (!/\.(mp3|m4a|wav)$/i.test(file.name) || !file.size || file.size>52428800) {
          file=null; fields.audio.value='';
          status.textContent='50MB 이하 MP3, M4A, WAV 파일을 선택해 주세요.';
          return;
        }
        audio.src=objectUrl=URL.createObjectURL(file);
        audio.hidden=false;
        audio.load();
      };
      function validate() {
        if (!fields.title.value.trim() || !fields.body.value.trim()){
          status.textContent='제목과 본문을 입력해 주세요.'; return false;
        }
        if (fields.source_url.value && !sourceUrl(fields.source_url.value)) {
          status.textContent='https://로 시작하는 공개 주소를 입력해 주세요.'; return false;
        }
        return true;
      }
      const toggle = find('[data-preview]');
      function toggleView() {
        if (preview.hidden && !validate()) return;
        preview.hidden=!preview.hidden; main.hidden=!preview.hidden;
        toggle.textContent = preview.hidden ? '미리보기' : '계속 쓰기';
        if (preview.hidden) return;
        renderText(preview,fields.body.value);
        const heading=document.createElement('h2');
        heading.textContent=fields.title.value;
        preview.prepend(heading);
        const url=sourceUrl(fields.source_url.value);
        if(url){
          const a=document.createElement('a');
          a.href=url; a.target='_blank'; a.rel='noopener noreferrer'; a.textContent='원본 보기 ↗';
          heading.after(a);
        }
        preview.scrollTop=0;
      }
      toggle.onclick = toggleView;
      form.onsubmit = async event => {
        event.preventDefault();
        if(sending || !validate()) return;
        const body = {};
        for(const k of ['title','speaker','topic','body','source_url']) body[k]=fields[k].value.trim();
        if (post && !post.written && body.body===initialText.trim()) delete body.body;
        try {
          sending=true;
          for(const el of fields) el.disabled=true;
          if(file && !uploaded) {
            const seconds=Math.floor(audio.duration);
            if (!Number.isFinite(seconds) || seconds<1 || seconds>86400) throw Error('audio');
            const ext=file.name.split('.').pop().toLowerCase();
            const name=crypto.randomUUID()+'.'+ext;
            status.textContent='음원을 올리고 있어요…';
            await api('/storage/v1/object/'+bucket+'/'+name,'POST',file,{type:mime[ext],write:true});
            if (token!==generation) return;
            uploaded={audio_path:name,seconds};
          }
          Object.assign(body,uploaded);
          status.textContent='저장하고 있어요…';
          const saved=await save(post,body);
          if(token!==generation) return;
          close();
          refresh(saved);
        } catch(e) {
          if(token!==generation) return;
          sending=false;
          for(const el of fields) el.disabled=false;
          status.textContent=message(e);
        }
      };
      dialog.showModal();
    }
    function message(e) {
      return ({stale:'다른 곳에서 수정한 글입니다. 본문을 복사한 뒤 새로고침해 주세요.',
        audio:'재생 가능한 음원인지 확인해 주세요.',
        upload:'음원을 올리지 못했어요. 파일과 연결을 확인해 주세요.',
        login:'관리자 로그인을 다시 확인해 주세요.'})[e.message] ||
          '저장 결과를 확인하지 못했어요. 목록을 확인한 뒤 다시 시도해 주세요.';
    }
    async function save(post,body) {
      const id=post ? '&number=eq.'+post.number+'&revision=eq.'+post.revision : '';
      const rows=await api('/rest/v1/ps_reading_posts?select=number'+id,post?'PATCH':'POST',body,{returnRow:true,write:true});
      if(!rows[0]?.number) throw Error('stale');
      return rows[0].number;
    }
    async function visibility(post) {
      if(!post.hidden && !confirm('이 글을 목록에서 숨길까요? 관리자는 다시 공개할 수 있어요.')) return;
      owner=account();
      const token=generation;
      try{
        const saved=await save(post,{hidden:!post.hidden});
        if(token===generation) refresh(post.hidden ? saved : 0);
      }catch(e){if(token===generation) alert(message(e));}
    }
function trash(post) {
      close();
      owner=account();
      if(!owner) return;
      const token=generation;
      const dialog=editor=document.createElement('dialog');
      dialog.className='reading-editor reading-trash';
      dialog.setAttribute('aria-labelledby','readingTrashTitle');
      dialog.innerHTML='<header><h2 id="readingTrashTitle"></h2><button type="button" data-cancel aria-label="닫기">×</button></header>'+
        '<section></section><p role="status"></p><footer></footer>';
      const title=dialog.querySelector('h2'), list=dialog.querySelector('section');
      const status=dialog.querySelector('[role=status]'), footer=dialog.querySelector('footer');
      function action(text,fn) {
        const b=document.createElement('button');
        b.type='button'; b.textContent=text; b.onclick=fn;
        return b;
      }
      function cancel() { if(!sending) close(); }
      dialog.oncancel=e=>{e.preventDefault();cancel();};
      dialog.querySelector('[data-cancel]').onclick=cancel;
      function name(row) {
        const p=document.createElement('strong');
        p.translate=false;
        p.textContent=row.number+'화 · '+row.title;
        return p;
      }
      async function move(row,restore) {
        if(sending || generation!==token) return;
        sending=true;
        status.textContent=restore?'복원하고 있어요…':'삭제하고 있어요…';
        for(const b of dialog.querySelectorAll('button')) b.disabled=true;
        try {
          const saved=await save(row,{hidden:true,deleted_at:restore?null:'now'});
          if(generation!==token) return;
          close();
          if(restore) refresh(saved,'숨김 상태로 복원했어요.');
          else refresh(0,'휴지통으로 옮겼어요.',saved);
        }catch(e){
          if(generation!==token) return;
          sending=false;
          for(const b of dialog.querySelectorAll('button')) b.disabled=false;
          status.textContent=e.message==='stale'?'이미 변경된 글입니다. 목록을 새로고침해 주세요.':message(e);
        }
      }
      if(post) {
        title.textContent='이 글을 삭제할까요?';
        const note=document.createElement('p');
        note.textContent='글과 첨부 음원이 목록에서 사라집니다. 휴지통에서 복원할 수 있어요.';
        list.append(name(post),note);
        const remove=action('휴지통으로 이동',()=>move(post,false));
        remove.className='reading-remove';
        footer.append(action('취소',cancel),remove);
      } else {
        title.textContent='휴지통';
        const hint=document.createElement('p');
        hint.textContent='복원한 글은 숨김 상태로 돌아옵니다. 공개하려면 글에서 다시 공개를 누르세요.';
        list.append(hint);
        status.textContent='글을 불러오는 중이에요.';
        api('/rest/v1/ps_reading_posts?select=number,title,revision&deleted_at=not.is.null&order=deleted_at.desc','GET')
          .then(rows=>{
            if(generation!==token || account()!==owner) return;
            status.textContent=rows.length?'':'휴지통이 비어 있어요.';
            for(const row of rows) {
              const line=document.createElement('div');
              line.append(name(row),action('복원',()=>move(row,true)));
              list.append(line);
            }
          }).catch(()=>{if(generation===token) status.textContent='휴지통을 불러오지 못했어요. 다시 시도해 주세요.';});
      }
      document.body.append(dialog);
      dialog.showModal();
    }
    return {account, feed, article, audioUrl, open, close, visibility, trash};
  }
  root.PSCommunityPublishing={create,renderText,sourceUrl};
})(window);
