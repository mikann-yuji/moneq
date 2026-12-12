'use client'

import {sharingEnabled} from '@/features/sharing/enabled'
import Link from 'next/link'
import {useState} from 'react'
import {call,dateJST,stamp,useSharing} from '@/features/sharing/provider'
import {useAuthStore} from '@/features/auth/store'

export default function Invite() {
  const uid=useAuthStore(s=>s.user?.uid)
  if(!sharingEnabled) return <main className="p-6">パートナー連携は準備中です。<Link href="/">家計簿へ戻る</Link></main>
  return uid?<Panel key={uid}/>:null
}

function Panel(){
  const {status:s,message,refresh}=useSharing()
  const [name,setName]=useState('')
  const [code,setCode]=useState('')
  const [issued,setIssued]=useState<{code:string;token:string}>()
  const [found,setFound]=useState<{name:string;token:string}>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [confirm,setConfirm]=useState(false)
  const year=dateJST().getFullYear()
  async function act(action:string){
    setBusy(true);setError('')
    try{
      const args={start:year,consent:1,name,code,token:found?.token||s?.token||'',group:s?.group||''}
      if(action==='lookup'){
        setFound(await call<{name:string;token:string}>(action,args))
        return
      }
      const result=await call<{code:string;token:string}>(action,args)
      setIssued(action==='issue'?result:undefined)
      setFound(undefined);setConfirm(false);setCode('');refresh()
    }catch(e){setError(e instanceof Error?e.message:'再試行してください')}
    finally{setBusy(false)}
  }
  const button='w-full rounded-xl bg-emerald-800 text-white py-3 font-bold disabled:opacity-40'
  const field='w-full p-3 border rounded-xl border-slate-300'
  const consent=<p className="p-4 rounded-xl bg-amber-50 text-sm leading-6">{year}年1月から今月までと今後の月別収入・固定費・変動費・予算補完額を相互に共有します。集計額は運営管理者も閲覧できます。明細・メモ・カテゴリ名は共有しません。どちらからでも解除できます。</p>
  return <main className="max-w-lg mx-auto p-4 text-slate-800">
    <Link href="/">← 家計簿</Link>
    <h1 className="font-bold text-2xl my-6">パートナー連携</h1>
    <fieldset disabled={busy} className="min-w-0 bg-white shadow-sm rounded-2xl p-5 space-y-4">
      {!s && <p>{message||'確認中…'}</p>}
      {s?.state==='free'&&<>
        {consent}
        <label>相手に表示する名前<input className={field} maxLength={24} value={name} onChange={e=>setName(e.target.value)}/></label>
        {!found&&<button className={button} disabled={!name.trim()} onClick={()=>act('issue')}>同意して招待コードを発行</button>}
        <label className="block pt-3">相手の招待コード<input className={field} value={code} placeholder="XXXX-XXXX" maxLength={12} onChange={e=>{setFound(undefined);setCode(e.target.value)}}/></label>
        {found?<><p>{found.name} さんと連携します</p><button className={button} disabled={!name.trim()} onClick={()=>act('apply')}>同意して申請</button></>:
          <button className={button} disabled={!code.trim()} onClick={()=>act('lookup')}>招待を確認</button>}
      </>}
      {s?.state==='issued'&&<>
        <h2>あなたの招待コード</h2>
        {issued?.token===s.token?<><p className="text-center font-mono text-3xl tracking-widest">{issued.code.slice(0,4)}-{issued.code.slice(4)}</p>
          <button className={button} onClick={()=>navigator.clipboard.writeText(issued.code).then(()=>setError('コピーしました')).catch(()=>setError('コードを選択してコピーしてください'))}>コードをコピー</button>
          {typeof navigator.share==='function'&&<button onClick={()=>navigator.share({text:'Moneq 招待コード '+issued.code}).catch(()=>{})}>共有する</button>}
          <p>画面を閉じるとコードを再表示できません。</p></>:<p>再発行するには招待を取り消してください。</p>}
      </>}
      {s?.state==='pending'&&<>
        <h2>{s.name} さんと連携申請中</h2>
        <p>別の連絡手段で次の番号が一致することを確認してください。</p>
        <p className="text-3xl text-center tracking-widest">{s.match}</p>
        {s.host?<>{consent}<button className={button} onClick={()=>act('approve')}>番号を確認し、同意して承認</button></>:<p>相手の承認を待っています。</p>}
      </>}
      {s&&(s.state==='issued'||s.state==='pending')&&<>
        <p>有効期限 {stamp(s.until)}（年末まで）</p>
        <button onClick={()=>act('cancel')}>{!s.host?'申請を撤回':s.state==='issued'?'招待を取り消す':'申請を拒否'}</button>
      </>}
      {s?.state==='linked'&&<>
        <h2 className="font-bold">{s.name} さんと連携中</h2>
        <p>{s.start}年1月からの月別収入・固定費・変動費・予算補完額を共有中</p>
        <p>最終更新<br/>自分 {stamp(s.mine)}<br/>相手 {stamp(s.theirs)}</p>
        <Link href="/report" className={button+' block text-center'}>年間レポートを見る</Link>
        {confirm?<><p>双方の共有レポートを停止し、共有データを削除します。個人の記録は残ります。相手が保存した画像等は回収できません。</p>
          <button className="text-red-700" onClick={()=>act('unlink')}>連携解除を確定</button>
          <button className="ml-4" onClick={()=>setConfirm(false)}>戻る</button></>:
          <button className="text-red-700" onClick={()=>setConfirm(true)}>連携を解除</button>}
        <p>{message}</p>
      </>}
      <p role="status">{error}</p>
      <button className="text-emerald-800" onClick={()=>refresh()}>{s?.state==='linked'?'自分の集計を更新':'状態を更新'}</button>
    </fieldset>
  </main>
}
