-- Freeze chat without deleting any content. Restore the previous frontend release separately.
begin;
revoke execute on function public.ps_channels(uuid,jsonb) from public,anon,authenticated;
notify pgrst, 'reload schema';
commit;
