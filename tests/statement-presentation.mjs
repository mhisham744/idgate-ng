// Browser and real XLSX export regression tests. Run against a classic Vite development server.
// Each browser uses isolated storage with shared-state API calls blocked.
import {chromium,webkit,expect} from '@playwright/test';
import ExcelJS from 'exceljs';
import {writeFile,mkdir} from 'node:fs/promises';
const base=process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5187';
const out=process.env.TEST_ARTIFACT_DIR ?? '/tmp/idgate-statement-qa';await mkdir(out,{recursive:true});
const results=[];
async function chooseFolder(page,name){
 const switcher=page.getByRole('button',{name:'Choose mailbox',exact:true});
 if(await switcher.isVisible()){
  await switcher.click();
  await page.getByRole('dialog',{name:'Mailboxes',exact:true}).getByRole('button',{name}).click();
 }else await page.locator('.classic-note-folders').getByRole('button',{name}).click();
}
for (const [name,engine] of [['chromium',chromium],['webkit',webkit]]) {
 const browser=await engine.launch({headless:true});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
  await page.route('**/api/**',r=>r.fulfill({json:{people:{},items:[]}}));
  await page.route('**/api/state**',r=>r.fulfill({status:404,json:{}}));
  await page.route('**/api/egypt-news**',r=>r.fulfill({json:{items:[]}}));
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByRole('button').filter({hasText:'Hossam Kamal Fouad'}).first().click();
  await page.getByRole('button',{name:'Authenticate',exact:true}).click();
  await expect(page.locator('main')).toHaveAttribute('data-route','/home');
  await page.evaluate(async()=>{
    const resource=performance.getEntriesByType('resource').find(entry=>entry.name.includes('/src/store/index.ts'));
    const {useStore}=await import(resource?.name ?? '/src/store/index.ts');
    window.statementStore=useStore;
    const saved={state:useStore.getState()};
    const sender={kind:'normal',normalId:'n_hossam'};
    const additional={...saved.state.normals.find(n=>n.id!=='n_hossam'),id:'qa_third',fullName:'QA Third Recipient'};
    const others=[...saved.state.normals.filter(n=>n.id!=='n_hossam').slice(0,2),additional].map(n=>({kind:'normal',normalId:n.id}));
    const past='2026-01-01T12:00:00.000Z';
    const base={from:sender,to:others,subject:'',body:'Report detail with Arabic: اختبار',createdAt:past,targetDate:'2099-12-20',targetTime:'14:30',targetVenue:'Board room',needsResponse:true,status:'pending',readBy:[],history:[],frozen:false};
    const recs=()=>others.map((ref,i)=>({ref,status:i===2?'pending':'closed',notResponded:i===1,thread:i===1?[{id:'deadline-'+i,at:past,by:sender,type:'system',text:'deadline-closed',noReply:true,readBy:['n:n_hossam']}]:i===0?[{id:'responded-'+i,at:past,by:ref,type:'status',status:'closed',readBy:[ref.kind==='normal'?'n:'+ref.normalId:'']}]:[]}));
    const valuation={...base,id:'qa-valuation',kind:'valuation',evalType:'subject',subject:'QA Valuation',recipients:recs().map((r,i)=>({...r,rating:i===0?'good':i===1?'low':'outstanding'}))};
    const voting={...base,id:'qa-voting',kind:'voting',evalType:'statements',subject:'QA Voting',ballot:['Adopt policy'],recipients:recs().map((r,i)=>({...r,ballotChoices:[i===0?'agree':'disagree']}))};
    const election={...base,id:'qa-election',kind:'election',evalType:'persons',subject:'QA Election',sections:[{name:'Board chair',max:1,options:['Candidate A','Candidate B']}],recipients:recs().map((r,i)=>({...r,sectionChoices:[i===0?['Candidate A']:['Candidate B']]}))};
    const notification={...base,id:'qa-notification',kind:'other',subject:'QA Notification',recipients:recs().map(r=>({...r,notResponded:false,thread:[],status:'pending'}))};
    const closed={...valuation,id:'qa-closed',subject:'QA Closed',recipients:valuation.recipients.map(r=>({...r,status:'closed'}))};
    const cancelled={...base,id:'qa-cancelled',kind:'task',subject:'QA Cancelled Incoming',from:others[0],to:[sender],cancelled:true,readBy:['n:n_hossam'],recipients:[{ref:sender,status:'accepted',thread:[{id:'cancel-event',at:past,by:others[0],type:'system',text:'cancelled',noReply:true,readBy:['n:'+others[0].normalId]}]}]};
    useStore.setState({normals:[...saved.state.normals,additional],notifications:[valuation,voting,election,notification,closed,cancelled]});
    location.hash='#/notifications';
  });
  await expect(page.locator('main')).toHaveAttribute('data-route','/notifications');
  const incoming=page.locator('.classic-note-card').filter({hasText:'QA Cancelled Incoming'});
  await expect(incoming).toHaveClass(/classic-note-card-unread/);
  await incoming.click();
  await expect(page.getByRole('dialog')).toContainText('Cancelled');
  await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first().click();
  await expect(incoming).not.toHaveClass(/classic-note-card-unread/);
  await chooseFolder(page,/^Sent/);
  for(const kind of ['valuation','voting','election','notification']) {
    const title='QA '+kind[0].toUpperCase()+kind.slice(1);
    await page.locator('.classic-note-card').filter({hasText:title}).click();
    const dialog=page.getByRole('dialog').last();
    if(kind!=='notification') {
      const tally=dialog.getByTestId('assessment-tally');
      await expect(tally).toContainText('Total recipients: 3');
      await expect(tally).toContainText('Not Respond');
      await expect(tally).toContainText('33%');
      await dialog.getByRole('button',{name:'Edit',exact:true}).click();
      await expect(dialog.locator('input')).toHaveCount(1);
      await expect(dialog.locator('input')).toHaveAttribute('type','date');
      await dialog.getByRole('button',{name:'Save',exact:true}).click();
    }
    const download=page.waitForEvent('download');
    await dialog.getByRole('button',{name:'Download',exact:true}).click();
    const dl=await download;
    expect(dl.suggestedFilename()).toMatch(/.xlsx$/);
    const path=out+'/'+name+'-'+kind+'.xlsx';await dl.saveAs(path);
    const wb=new ExcelJS.Workbook();await wb.xlsx.readFile(path);
    expect(wb.worksheets.map(s=>s.name)).toEqual(['Summary','Recipients','Status history']);
    const values=[];wb.getWorksheet('Summary').eachRow(r=>values.push(...r.values));
    expect(values).toContain(title);expect(values).toContain('Report detail with Arabic: اختبار');
    expect(values).toContain('Board room');expect(values).toContain(3);
    expect(wb.getWorksheet('Recipients').getCell('A4').value).toBeTruthy();
    expect(wb.getWorksheet('Recipients').rowCount).toBe(6);
    expect(wb.getWorksheet('Recipients').views[0].state).toBe('frozen');
    expect(wb.getWorksheet('Summary').getCell('A1').fill.fgColor.argb).toBe('FF203E56');
    if(kind!=='notification') {
      expect(values).toContain('Not Respond');expect(wb.getWorksheet('Recipients').getCell('C5').value).toBe('Not Respond');
      expect(wb.getWorksheet('Recipients').getCell('D5').value).toBe('Not Respond');
      expect(values).toContain(1/3);
      expect(wb.getWorksheet('Recipients').getCell('D6').value).toBe('Pending');
      if(kind==='valuation') expect(values).toContain('Subject Valuation');
    }
    if(kind!=='notification') {
      // Saved choices remain a draft until the recipient submits with Close.
      const before=await page.evaluate(async kind=>{
        const resource=performance.getEntriesByType('resource').find(entry=>entry.name.includes('/src/lib/noteExport.ts'));
        const {assessmentSummary}=await import(resource?.name ?? '/src/lib/noteExport.ts');
        return assessmentSummary(window.statementStore.getState().notifications.find(n=>n.id==='qa-'+kind),'en');
      },kind);
      const outcome=kind==='valuation'?'Outstanding':kind==='voting'?'Disagree':'Candidate B';
      expect(before.find(row=>row.outcome===outcome).count).toBe(0);
      expect(before.find(row=>row.outcome==='Pending').count).toBe(1);
      await page.evaluate(kind=>{
        const store=window.statementStore;store.getState().signIn('qa_third');
        store.getState().respondNotification('qa-'+kind,'n:qa_third','closed');
        store.getState().signIn('n_hossam');
      },kind);
      await expect(dialog.getByRole('button',{name:'Edit',exact:true})).toBeDisabled();
      const after=await page.evaluate(async kind=>{
        const resource=performance.getEntriesByType('resource').find(entry=>entry.name.includes('/src/lib/noteExport.ts'));
        const {assessmentSummary}=await import(resource?.name ?? '/src/lib/noteExport.ts');
        return assessmentSummary(window.statementStore.getState().notifications.find(n=>n.id==='qa-'+kind),'en');
      },kind);
      expect(after.find(row=>row.outcome===outcome).count).toBe(1);
      expect(after.find(row=>row.outcome===outcome).share).toBe(1/3);
      expect(after.find(row=>row.outcome==='Pending').count).toBe(0);
      const submittedDownload=page.waitForEvent('download');
      await dialog.getByRole('button',{name:'Download',exact:true}).click();
      const submittedFile=out+'/'+name+'-'+kind+'-submitted.xlsx';await (await submittedDownload).saveAs(submittedFile);
      const submittedWorkbook=new ExcelJS.Workbook();await submittedWorkbook.xlsx.readFile(submittedFile);
      expect(submittedWorkbook.getWorksheet('Recipients').getCell('D6').value).toBe(outcome);
    }
    await dialog.getByRole('button',{name:'Close',exact:true}).first().click();
  }
  await page.locator('.classic-note-card').filter({hasText:'QA Closed'}).click();
  for(const action of ['Edit','Freeze','Message all','Cancel']) await expect(page.getByRole('dialog').getByRole('button',{name:action,exact:true})).toBeDisabled();
  await expect(page.getByRole('dialog').getByRole('button',{name:'Download',exact:true})).toBeEnabled();
  await page.screenshot({path:out+'/'+name+'-closed-mobile.png',fullPage:true});
  await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first().click();
  const roleKey=await page.evaluate(()=>{
    const saved={state:window.statementStore.getState()};
    const role=saved.state.virtuals.find(v=>v.linkedNormalId==='n_hossam'&&v.status==='active');
    const from={kind:'normal',normalId:saved.state.normals.find(n=>n.id!=='n_hossam').id};
    const personal={kind:'normal',normalId:'n_hossam'},virtual={kind:'virtual',virtualId:role.id};
    const at=new Date().toISOString();
    const notifications=[{id:'qa-perspectives',kind:'task',from,to:[personal,virtual],subject:'QA Private Perspectives',body:'Shared envelope',createdAt:at,needsResponse:true,status:'closed',history:[],readBy:[],recipients:[personal,virtual].map((ref,i)=>({ref,status:'closed',thread:[{id:'private-'+i,at,by:from,type:'message',text:i?'For role only':'For personal only',readBy:['n:'+from.normalId]}]}))}];
    window.statementStore.setState({notifications});return 'v:'+role.id;
  });
  await chooseFolder(page,/^Inbox/);
  const privateCard=page.locator('.classic-note-card').filter({hasText:'QA Private Perspectives'});
  await privateCard.click();
  await expect(page.getByRole('dialog')).toContainText('For personal only');
  await expect(page.getByRole('dialog')).not.toContainText('For role only');
  await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first().click();
  await expect(privateCard).toHaveClass(/classic-note-card-unread/);
  await privateCard.click();
  await page.getByRole('dialog').getByLabel('View as').selectOption(roleKey);
  await expect(page.getByRole('dialog')).toContainText('For role only');
  await expect(page.getByRole('dialog')).not.toContainText('For personal only');
  await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).first().click();
  await expect(privateCard).not.toHaveClass(/classic-note-card-unread/);
  await chooseFolder(page,/^Vacancy Log/);
  await expect(page.locator('main')).toContainText('Vacancy Log');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(392);
  expect(errors).toEqual([]);
  results.push({engine:name,passed:true,exports:7,checks:['cancelled unread clearing','Not Respond all-recipient denominator','draft choices remain pending until recipient submits; UI and XLSX update after submission','date-only editing','disabled closed sender actions','real XLSX roundtrip metadata/results/history/styles','Vacancy Log integration','private perspectives and identity-specific read markers']});
  console.log('PASS',name);await page.close();
 } finally {await browser.close();}
}
await writeFile(out+'/results.json',JSON.stringify(results,null,2));
