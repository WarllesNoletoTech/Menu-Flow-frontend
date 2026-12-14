'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {BackgroundRefresh} from '../../lib/background-refresh';
import {useDashboard} from './DashboardContext';

// Only read authoritative state while the page is visible. Keep one request
// in flight; focus, polling and an explicit refresh share that operation.
export function useLiveResource<T>(path:string,intervalMs=15000){
  const {request}=useDashboard();
  const queue=useMemo(()=>new BackgroundRefresh(),[]);
  const [data,setData]=useState<T>();
  const [error,setError]=useState('');
  const load=useCallback((afterCurrent=false)=>queue.run(path,async ({signal,isCurrent})=>{
    try{
      const result=await request<T>(path,{signal,cache:'no-store'});
      if(isCurrent()){setData(result);setError('');}
    }catch(cause){
      // A previous green badge must not survive an unavailable connection.
      if(isCurrent()){setData(undefined);setError(cause instanceof Error?cause.message:'Não foi possível confirmar os dados.');}
    }
  },afterCurrent),[path,queue,request]);
  useEffect(()=>{
    setData(undefined);setError('');
    const foreground=()=>{if(!document.hidden)void load();};
    foreground();
    const timer=window.setInterval(foreground,intervalMs);
    document.addEventListener('visibilitychange',foreground);
    window.addEventListener('focus',foreground);
    return ()=>{
      queue.cancel();window.clearInterval(timer);
      document.removeEventListener('visibilitychange',foreground);
      window.removeEventListener('focus',foreground);
    };
  },[intervalMs,load,queue]);
  const refresh=useCallback(()=>load(true),[load]);
  const retry=useCallback(()=>{void refresh();},[refresh]);
  return {data,error,retry,refresh};
}
