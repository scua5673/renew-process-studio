/* Player information comes from teamEvalList, filtered by the same permissions
   as the rest of IDP. Keep source fields and the original story intact. */
window.PSCoachProfile=function(player,escape){
  const info=player.profile||{};
  const text=s=>escape(String(Array.isArray(s)?s.join('\n'):s||'').trim()||'—');
  const card=(label,value,detail)=>'<section><strong>'+label+'</strong><p>'+text(value)+'</p>'+(detail?'<small>'+text(detail)+'</small>':'')+'</section>';
  return '<div class="pc-profile">'+card('프로필',info.role||player.name,[info.dob,info.height&&info.height+' cm',info.weight&&info.weight+' kg'].filter(Boolean).join(' · '))+
    card('강점',info.strengths)+card('보완할 점',info.develop)+card('롤모델',info.roleModel,info.roleModelReason)+'</div>';
};
