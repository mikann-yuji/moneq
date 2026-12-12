import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initializeApp,deleteApp} from 'firebase/app'
import {connectAuthEmulator,getAuth,signInAnonymously} from 'firebase/auth'
import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions'
import {connectFirestoreEmulator,getFirestore,doc,getDocFromServer,setDoc} from 'firebase/firestore'

test('年間サマリー・認証から解除まで', {timeout:90000}, async t=>{
  const date=new Date(Date.now()+32400000)
  const year=date.getUTCFullYear()
  const client=async()=>{
    const app=initializeApp({projectId:'demo-annual',apiKey:'demo-only'},crypto.randomUUID())
    t.after(()=>deleteApp(app))
    const auth=getAuth(app)
    connectAuthEmulator(auth,'http://127.0.0.1:9410',{disableWarnings:true})
    const functions=getFunctions(app)
    connectFunctionsEmulator(functions,'127.0.0.1',5410)
    const db=getFirestore(app)
    connectFirestoreEmulator(db,'127.0.0.1',8416)
    await signInAnonymously(auth)
    const send=httpsCallable(functions,'annualSharing')
    return {db,run:async(action,args={})=>(await send({action,name:'テスト',start:year,consent:1,...args})).data}
  }
  const [a,b,c]=await Promise.all([client(),client(),client()])
  const issue=await a.run('issue')
  const found=await b.run('lookup',issue)
  await b.run('apply',{...issue,token:found.token})
  assert.equal((await a.run('status')).match,(await b.run('status')).match)
  await a.run('approve',{token:issue.token})
  const {group}=await a.run('status')
  const row={earned:400000,fixedTotal:150000,variableTotal:100000,actual:true,estimated:true,incomeBudget:400000,fixedBudget:0,excluded:0}
  const key={group,year}
  const publish=(client,value)=>client.run('publish',{...key,version:0,request:crypto.randomUUID(),rows:Array(date.getUTCMonth()+1).fill(value)})
  await publish(a,row)
  assert.equal((await b.run('read',key)).mine.length,0)
  await publish(b,{...row,earned:300000,incomeBudget:0,estimated:false,fixedTotal:80000,variableTotal:120000})
  const {mine,other}=await a.run('read',key)
  assert.equal(mine.length,date.getUTCMonth()+1)
  assert.equal(other.length,mine.length)
  assert.equal(mine[0].earned+other[0].earned,700000)
  await assert.rejects(c.run('read',key))
  const ref=doc(a.db,'AnnualSharing/v1/groups/'+group+'/years/'+year+'-0')
  await assert.rejects(getDocFromServer(ref),{code:'permission-denied'})
  await assert.rejects(setDoc(ref,{bad:true}),{code:'permission-denied'})
  await b.run('unlink',key)
  assert.equal((await a.run('status')).state,'free')
  await assert.rejects(a.run('read',key))
  const url='http://127.0.0.1:8416/v1/projects/demo-annual/databases/(default)/documents/'+ref.path
  const status=async()=> (await fetch(url,{headers:{Authorization:'Bearer owner'}})).status
  for(let i=0;i<40 && await status()===200;i++) await new Promise(r=>setTimeout(r,500))
  assert.equal(await status(),404)
})