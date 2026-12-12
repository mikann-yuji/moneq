'use client'

import {sharingEnabled} from '@/features/sharing/enabled'
import {httpsCallable} from 'firebase/functions'
import {createContext, useContext, useEffect, useState, ReactNode} from 'react'
import {auth,sharingFunctions} from '@/lib/firebase'
import {useAuthStore} from '@/features/auth/store'
import {readReport} from '@/features/report/read'
import {month, Month} from '@/features/report/calculations'
import {localDB} from '@/localDB'

export type Status = {
  state:'free'|'pending'|'issued'|'linked'
  group:string; start:number; name:string; updated:number; mine:number; theirs:number
  host:boolean; token:string; until:number; match:string
}
export function dateJST() {
  const now=new Date(Date.now()+32400000)
  return new Date(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())
}
export async function call<T=unknown>(action:string,args:Record<string,unknown>={}) {
  const user=auth.currentUser
  if(!user) throw Error('ログインしてください')
  const response=await httpsCallable<unknown,T>(sharingFunctions,'annualSharing')({action,...args})
  if(auth.currentUser!==user) throw Error('再ログインしてください')
  return response.data
}
export const stamp=(time:number)=>time?new Date(time).toLocaleString('ja-JP'):'同期待ち'
export function project(m:Month) {
  const {earned,fixedTotal,incomeBudget,fixedBudget,estimated,actual,excluded}=m
  return {earned,fixedTotal,variableTotal:m.spent-fixedTotal,incomeBudget,fixedBudget,estimated,actual,excluded}
}
export type Row=ReturnType<typeof project>
const Sharing=createContext<{status?:Status;message:string;refresh:(sync?:boolean)=>void}>({message:'',refresh:()=>{}})
export const useSharing=()=>useContext(Sharing)

async function publish(uid:string,key:CryptoKey,status:Status,valid:()=>boolean) {
  const today=dateJST()
  if(new Date().getTimezoneOffset()!==-540) throw Error('日本時間で同期してください')
  for(let year=status.start;year<=today.getFullYear();year++) {
    if(!valid()) return
    const args={year,group:status.group}
    const {version}=await call<{version:number}>('version',args)
    const {data,budgetError}=await readReport(uid,key,year,today,true)
    if(budgetError) throw Error('予算の取得を再試行します')
    const rows=Array.from({length:year===today.getFullYear()?today.getMonth()+1:12},
      (_,i)=>project(month(data,year,i+1,today)))
    if(!valid()||auth.currentUser?.uid!==uid) return
    for(const table of localDB.tables) {
      if(await table.filter(r=>r.Synced===false).first()) throw Error('個人の保存完了後に再試行します')
    }
    if(!valid()||auth.currentUser?.uid!==uid) return
    await call('publish',{...args,version,rows,request:crypto.randomUUID()})
  }
}

export function SharingProvider({children}:{children:ReactNode}) {
  const {user,dek}=useAuthStore()
  const uid=user?.uid
  const [state,set]=useState<{uid:string;status?:Status;message:string}>()
  useEffect(()=>{
    if(!sharingEnabled || !uid || !dek) {set(undefined);return}
    let disposed=false, busy=false, again=false, dirty=true, retries=0, previous='', serial=0
    let timer:ReturnType<typeof setTimeout>
    const valid=()=>!disposed && auth.currentUser?.uid===uid && navigator.onLine
    const run=async()=>{
      if(!valid()) return
      if(busy){again=true;return}
      busy=true
      const ticket=serial
      let status:Status|undefined
      try {
        status=await call<Status>('status')
        if(!valid()||ticket!==serial)return
        const tag=(status.state==='linked'?'linked-'+status.group:status.state==='free'?'free':'waiting')+'-'+dateJST().getMonth()
        if(status.state==='linked' && (dirty||tag!==previous)){
          set({uid,status,message:'共有データを更新中…'})
          await publish(uid,dek,status,()=>valid()&&ticket===serial)
          if(!valid()||ticket!==serial)return
          status=await call<Status>('status')
          if(ticket!==serial)return
          dirty=false
        }
        previous=tag
        retries=0
        if(valid())set({uid,status,message:''})
      } catch(error) {
        if(valid()&&ticket===serial){
          set({uid,message:status?'共有更新を保留中。'+(error instanceof Error?error.message:''):'連携状態を確認できませんでした。'})
          if(retries<3) timer=setTimeout(run,[10000,30000,120000][retries++])
        }
      } finally {
        busy=false
        if(again){again=false;void run()}
      }
    }
    function refresh(){serial++;dirty=true;retries=0;set(undefined);void run()}
    function saved(){dirty=true;serial++;clearTimeout(timer);timer=setTimeout(run,5000)}
    function offline(){serial++;set({uid:uid!,message:'オフラインです'})}
    function focus(){if(!document.hidden)void run()}
    window.addEventListener('sharing-refresh',refresh)
    window.addEventListener('personal-saved',saved)
    window.addEventListener('online',refresh)
    window.addEventListener('offline',offline)
    document.addEventListener('visibilitychange',focus)
    const poll=setInterval(()=>{
      if(document.hidden)return
      const monthChanged=previous.startsWith('linked-') && !previous.endsWith('-'+dateJST().getMonth())
      if(monthChanged || ['/invite','/report'].includes(location.pathname)||previous.startsWith('waiting-'))void run()
    },30000)
    void run()
    return ()=>{
      disposed=true;clearTimeout(timer);clearInterval(poll)
      window.removeEventListener('sharing-refresh',refresh)
      window.removeEventListener('personal-saved',saved)
      window.removeEventListener('online',refresh)
      window.removeEventListener('offline',offline)
      document.removeEventListener('visibilitychange',focus)
    }
  },[uid,dek])
  const current=state?.uid===uid && dek?state:undefined
  return <Sharing.Provider value={{status:current?.status,message:current?.message||'',
    refresh:()=>window.dispatchEvent(new Event('sharing-refresh'))}}>{children}</Sharing.Provider>
}
