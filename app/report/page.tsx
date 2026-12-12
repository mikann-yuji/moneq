'use client'

import {Shared} from './Shared'
import {useSharing} from '@/features/sharing/provider'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import HamburgerMenu from '@/components/HamburgerMenu'
import { useAuthStore } from '@/features/auth/store'
import { month } from '@/features/report/calculations'
import { readReport } from '@/features/report/read'
import { Annual, Monthly } from './Reports'

export default function ReportPage() {
  const {user,dek}=useAuthStore()
  if(!user || !dek) return <p className="p-6">認証中…</p>
  return <Report key={user.uid} uid={user.uid} dek={dek}/>
}

function Report({uid,dek}:{uid:string;dek:CryptoKey}) {
  const [today,setToday]=useState(()=>new Date())
  const [period,setPeriod]=useState(()=>new Date(today.getFullYear(),today.getMonth(),1))
  const [annual,setAnnual]=useState(true)
  const [retry,refresh]=useState(0)
  const year=period.getFullYear()
  const number=period.getMonth()+1
  const {status,message,refresh:sync}=useSharing()
  const [view,choose]=useState(0)
  const linked=status?.state==='linked'?status:undefined
  const sharing=!!(annual&&linked&&view&&year>=linked.start)
  const current=year===today.getFullYear()
  const latest=current && (annual || number===today.getMonth()+1)
  const [loaded,setResult]=useState<(Awaited<ReturnType<typeof readReport>> & {year:number})>()
  const result=loaded?.year===year?loaded:undefined
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    const id=setInterval(()=>{
      const now=new Date()
      if(now.toDateString()!==today.toDateString())setToday(now)
    },60000)
    return ()=>clearInterval(id)
  },[today])
  useEffect(()=>{
    let valid=true
    setResult(undefined)
    setFailed(false)
    readReport(uid,dek,year,today).then(r=>{if(valid)setResult({...r,year})})
      .catch(()=>{if(valid)setFailed(true)})
    return ()=>{valid=false}
  },[uid,dek,year,retry,today])
  const months=useMemo(()=>result?Array.from({length:13},(_,i)=>month(result.data,year,i,today)):[],[result,year,today])
  function move(step:number) {
    setPeriod(annual?new Date(year+step,year+step===today.getFullYear()?today.getMonth():11,1):new Date(year,number-1+step,1))
  }
  const hasData=annual?months.slice(1).some(m=>m.active):months[number]?.active
  return <main lang="ja" className="min-h-screen bg-slate-50 text-slate-800">
    <div className="max-w-2xl mx-auto p-3 sm:p-6 space-y-4 text-sm tabular-nums [&_section]:bg-white [&_section]:rounded-2xl [&_section]:p-4 [&_section]:shadow-sm [&_h2]:font-bold [&_h2]:text-base [&_h2]:mb-4 [&_button]:cursor-pointer [&_button:disabled]:cursor-default">
      <header className="relative flex items-center justify-between">
        <Link href="/">← 家計簿</Link><h1 className="text-lg font-bold">収支レポート</h1><HamburgerMenu/>
      </header>
      {annual&&linked&&<div className="flex bg-emerald-100 rounded-xl p-1">
        {['自分','相手','ふたり'].map((label,i)=><button key={label} disabled={i>0&&year<linked.start}
          className="flex-1 py-2 rounded-lg aria-pressed:bg-white disabled:opacity-40"
          aria-pressed={(sharing?view:0)===i} onClick={()=>choose(i)}>{label}</button>)}
      </div>}
      {annual&&linked&&year<linked.start&&<p>共有は{linked.start}年1月からです。</p>}
      {message&&<Link className="block" href="/invite">{message}</Link>}
      <div className="flex bg-slate-200 rounded-xl p-1">
        {['年間','月間'].map((s,i)=><button key={s} aria-pressed={annual===(i===0)} className="rounded-lg flex-1 py-2 aria-pressed:bg-white aria-pressed:shadow-sm" onClick={()=>{choose(0);setAnnual(i===0)}}>{s}</button>)}
      </div>
      <div className="flex items-center justify-center gap-4">
        <button disabled={!!(sharing&&linked&&year<=linked.start)} aria-label="前へ" onClick={()=>move(-1)} className="p-2 text-xl">‹</button>
        <strong className="text-lg">{year}年{annual?'':number+'月'}</strong>
        <button aria-label="次へ" disabled={latest} onClick={()=>move(1)} className="p-2 text-xl disabled:opacity-25">›</button>
        {latest?'本日まで':<button onClick={()=>setPeriod(new Date(today.getFullYear(),today.getMonth(),1))}>{annual?'今年':'今月'}</button>}
      </div>
      {sharing&&linked?<Shared key={linked.group+year} status={linked} year={year} both={view===2}/>:<>
      {result?.pending&&<p>未同期の入力を含みます</p>}
      {result?.budgetError&&<p>予算を取得できないため実績のみ表示しています。</p>}
      {failed?<p role="alert">読み込めませんでした。</p>:!result?<p role="status">集計中…</p>:!hasData?<section>この期間の記録はありません</section>:
        annual?<Annual key={year} months={months.slice(1)} initial={number} open={n=>{setPeriod(new Date(year,n-1,1));setAnnual(false)}}/>:
        <Monthly key={+period} m={months[number]} previous={months[number-1]}/>}
      </>}
      <button className="w-full py-3 text-emerald-800" onClick={()=>sharing?sync():refresh(n=>n+1)}>{failed?'再試行':'最新のデータを取得'}</button>
    </div>
  </main>
}
