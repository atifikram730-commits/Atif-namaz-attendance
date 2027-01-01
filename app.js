// Keep the new app workspace separate; legacy demo data remains untouched and is not loaded.
const KEY='atif_namaz_v2';
const prayers=['فجر','ظہر','عصر','مغرب','عشاء'];
const $=id=>document.getElementById(id);
const today=()=>{const d=new Date();const y=d.getFullYear();const m=String(d.getMonth()+1).padStart(2,'0');const day=String(d.getDate()).padStart(2,'0');return `${y}-${m}-${day}`};
let db=load();
$('parentMessageDate').value=today();
function load(){try{const x=JSON.parse(localStorage.getItem(KEY))||{};return {mosque:'',mosquePhone:'',teacherName:'',teacherPhoto:'',students:[],attendance:{},messages:[],feedback:[],...x}}catch{return{mosque:'',mosquePhone:'',teacherName:'',teacherPhoto:'',students:[],attendance:{},messages:[],feedback:[]}}}
function pruneExpiredMessages(persist=false){const now=Date.now(),limit=40*24*60*60*1000;const before=(db.messages||[]).length;db.messages=(db.messages||[]).filter(m=>{let created=Number(m.createdAt);if(!Number.isFinite(created)||created<=0)created=Date.parse(m.date||'');if(!Number.isFinite(created)||created<=0)return true;return now-created<limit||created>now});if(persist&&db.messages.length!==before){try{localStorage.setItem(KEY,JSON.stringify(db))}catch(err){console.warn('Expired local messages could not be persisted as removed:',err)}}}
function save(){localStorage.setItem(KEY,JSON.stringify(db));render()}
pruneExpiredMessages(true);
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function serial(n){return String(n).padStart(4,'0')}
function shortName(name){const parts=name.trim().split(/\s+/).filter(Boolean);return parts.length>1?parts.slice(1,-1).join(' ')||parts[0]:parts[0]||''}
function show(view){document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===view));document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.view===view));if(view==='attendance')renderAttendance();if(view==='reports')renderReports();if(view==='messages')renderMessages();if(view==='accounts')renderParentPreview();if(view==='feedback')renderFeedback()}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>show(b.dataset.view)));
$('studentForm').addEventListener('submit',async e=>{e.preventDefault();if(db.students.filter(s=>!s.archived).length>=50){alert('اس مسجد میں 50 طلبہ کی حد پوری ہو چکی ہے۔');return}const name=$('studentName').value.trim();if(!name)return;const id=globalThis.crypto?.randomUUID?.()||('s'+Date.now()+Math.random().toString(16).slice(2));const nextSerial=db.students.reduce((max,x)=>Math.max(max,Number(x.serial)||0),0)+1;const guardianInputs=[$('parentPhone').value.trim(),$('parentPhone2').value.trim()].filter(Boolean);const guardianPhones=guardianInputs.map(normalizeIndianPhone);if(guardianPhones.some(phone=>!phone)){alert('سرپرست کا موبائل نمبر درست نہیں۔ 10 ہندسوں کا بھارتی نمبر یا +91 کے ساتھ درج کریں۔');return}if(new Set(guardianPhones).size!==guardianPhones.length){alert('دونوں سرپرست نمبروں کو الگ درج کریں۔');return}const student={id,name,short:shortName(name),father:$('fatherName').value.trim(),phone:guardianPhones[0]||'',guardianPhones,serial:serial(nextSerial),created:today()};if(activeMosqueId){if(!cloudReady){alert('آن لائن ریکارڈ ابھی لوڈ ہو رہا ہے۔ براہِ کرم چند لمحے انتظار کریں۔');return}try{const firestore=window.atifFirebase.firestore,base=firestore.collection('mosques').doc(activeMosqueId),childRef=base.collection('children').doc(id),capacityRef=base.collection('meta').doc('activeChildren');await firestore.runTransaction(async transaction=>{const capacity=await transaction.get(capacityRef);if(!capacity.exists)throw new Error('CAPACITY_SETUP_REQUIRED');const activeCount=Number(capacity.data().activeCount);if(!Number.isInteger(activeCount)||activeCount<0||activeCount>=50)throw new Error('CAPACITY_LIMIT');transaction.set(childRef,{name,father:student.father,contactPhone:student.phone,serial:student.serial,created:student.created,guardianPhones:student.guardianPhones});transaction.update(capacityRef,{activeCount:activeCount+1,lastChildId:id,lastOperation:'add',updatedAt:firebase.firestore.FieldValue.serverTimestamp()})})}catch(error){console.error('Save child:',error);alert(error.message==='CAPACITY_LIMIT'?'اس مسجد میں 50 فعال طلبہ کی حد پوری ہو چکی ہے۔':error.message==='CAPACITY_SETUP_REQUIRED'?'اس مسجد کی محفوظ طلبہ گنتی ابھی تیار ہونا باقی ہے۔ ریکارڈ محفوظ نہیں کیا گیا۔':'طالب علم آن لائن محفوظ نہیں ہو سکا۔ دوبارہ کوشش کریں۔');return}}db.students.push(student);e.target.reset();save();openQr(student.id)});
function openQr(id){const s=db.students.find(x=>x.id===id);if(!s)return;$('qrStudentName').textContent=s.short||s.name;$('qrSerial').textContent='سیریل نمبر: '+s.serial;$('qrMosque').textContent=db.mosque||'مسجد کا نام درج نہیں';$('qrCanvas').innerHTML='';const token=activeMosqueId?'ATIF-CHILD:'+activeMosqueId+':'+s.id:'ATIF-DEMO:'+s.id;if(window.QRCode){new QRCode($('qrCanvas'),{text:token,width:164,height:164,colorDark:'#102b46',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M})}else{$('qrCanvas').textContent='QR لائبریری لوڈ نہیں ہوئی؛ انٹرنیٹ چیک کریں۔'}$('qrDialog').showModal()}
$('closeQr').onclick=()=>$('qrDialog').close();$('printQr').onclick=()=>window.print();
function render(){ $('mosqueHeader').textContent=db.mosque||'مسجد کا نام درج کریں';$('mosqueName').value=db.mosque||'';$('mosquePhone').value=db.mosquePhone||'';$('teacherName').value=db.teacherName||'';renderTeacherPhoto();const activeCount=db.students.filter(s=>!s.archived).length;$('totalStudents').textContent=activeCount;$('studentCount').textContent=activeCount+' / 50 فعال';renderStudents();renderAttendance();renderReports();const entries=Object.entries(db.attendance).filter(([k])=>k.startsWith(today()+'|'));let p=0,a=0;entries.forEach(([,v])=>Object.values(v).forEach(x=>x==='حاضر'?p++:x==='غیر حاضر'?a++:null));$('presentToday').textContent=p;$('absentToday').textContent=a}
function renderStudents(){const el=$('studentList');el.innerHTML='';const active=db.students.filter(s=>!s.archived),archived=db.students.filter(s=>s.archived);if(!active.length&&!archived.length){el.innerHTML='<div class="panel muted">ابھی کوئی طالب علم درج نہیں۔</div>';return}const addRow=(s,isArchived)=>{const d=document.createElement('div');d.className='student-item';d.innerHTML=`<div class="student-meta"><strong>${esc(s.name)}</strong><small>سیریل نمبر: ${esc(s.serial)}${isArchived?' — غیر فعال':''}</small></div><button class="secondary mini" data-edit="${esc(s.id)}" type="button">نام درست کریں</button>${isArchived?'':'<button class="mini" data-qr="'+esc(s.id)+'">QR دکھائیں</button>'}<button class="${isArchived?'secondary':'danger'} mini-delete" data-${isArchived?'restore':'archive'}="${esc(s.id)}" type="button">${isArchived?'دوبارہ فعال کریں':'آرکائیو کریں'}</button>`;el.append(d)};if(active.length){const h=document.createElement('h3');h.textContent='فعال طلبہ';el.append(h);active.forEach(s=>addRow(s,false))}if(archived.length){const h=document.createElement('h3');h.textContent='غیر فعال طلبہ — پرانا ریکارڈ محفوظ';el.append(h);archived.forEach(s=>addRow(s,true))}el.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editStudentName(b.dataset.edit));el.querySelectorAll('[data-qr]').forEach(b=>b.onclick=()=>openQr(b.dataset.qr));el.querySelectorAll('[data-archive]').forEach(b=>b.onclick=()=>setStudentArchived(b.dataset.archive,true));el.querySelectorAll('[data-restore]').forEach(b=>b.onclick=()=>setStudentArchived(b.dataset.restore,false))}
async function editStudentName(id){const s=db.students.find(x=>x.id===id);if(!s)return;const entered=prompt('طالب علم کا درست نام درج کریں:',s.name);if(entered===null)return;const name=entered.trim();if(!name){alert('نام خالی نہیں ہو سکتا۔');return}if(name.length>80){alert('نام 80 حروف سے زیادہ نہیں ہو سکتا۔');return}if(name===s.name)return;if(activeMosqueId){if(!cloudReady){alert('آن لائن ریکارڈ ابھی لوڈ ہو رہا ہے۔');return}try{await window.atifFirebase.firestore.collection('mosques').doc(activeMosqueId).collection('children').doc(id).update({name})}catch(error){console.error('Edit child name:',error);alert('نام Firebase میں محفوظ نہیں ہو سکا؛ پرانا نام برقرار ہے۔');return}}s.name=name;s.short=shortName(name);save();alert('طالب علم کا نام درست کر دیا گیا۔ پرانی حاضری اور QR شناخت برقرار ہے۔')}
async function setStudentArchived(id,archived){const s=db.students.find(x=>x.id===id);if(!s||!!s.archived===archived)return;const action=archived?'غیر فعال':'دوبارہ فعال';if(!confirm('کیا آپ '+s.name+' کو '+action+' کرنا چاہتے ہیں؟ پرانی حاضری اور پیغامات محفوظ رہیں گے۔'))return;if(!archived&&db.students.filter(x=>!x.archived).length>=50){alert('اس مسجد میں 50 فعال طلبہ کی حد پوری ہے۔ پہلے کسی فعال طالب علم کو آرکائیو کریں۔');return}if(activeMosqueId){if(!cloudReady){alert('آن لائن ریکارڈ ابھی لوڈ ہو رہا ہے۔');return}try{const firestore=window.atifFirebase.firestore,base=firestore.collection('mosques').doc(activeMosqueId),childRef=base.collection('children').doc(id),capacityRef=base.collection('meta').doc('activeChildren');await firestore.runTransaction(async transaction=>{const capacity=await transaction.get(capacityRef);if(!capacity.exists)throw new Error('CAPACITY_SETUP_REQUIRED');const activeCount=Number(capacity.data().activeCount);if(!Number.isInteger(activeCount)||activeCount<0||activeCount>50)throw new Error('CAPACITY_SETUP_REQUIRED');if(!archived&&activeCount>=50)throw new Error('CAPACITY_LIMIT');transaction.update(childRef,{archived});transaction.update(capacityRef,{activeCount:activeCount+(archived?-1:1),lastChildId:id,lastOperation:archived?'archive':'restore',updatedAt:firebase.firestore.FieldValue.serverTimestamp()})})}catch(error){console.error('Archive child:',error);alert(error.message==='CAPACITY_LIMIT'?'اس مسجد میں 50 فعال طلبہ کی حد پوری ہے۔ پہلے کسی طالب علم کو غیر فعال کریں۔':error.message==='CAPACITY_SETUP_REQUIRED'?'اس مسجد کی محفوظ طلبہ گنتی ابھی تیار ہونا باقی ہے۔ ریکارڈ تبدیل نہیں کیا گیا۔':'تبدیلی Firebase میں محفوظ نہیں ہو سکی؛ کوئی مقامی تبدیلی نہیں کی گئی۔');return}}s.archived=archived;save();alert(archived?'طالب علم غیر فعال ہو گیا؛ اس کی حاضری اور پیغامات محفوظ ہیں۔':'طالب علم دوبارہ فعال ہو گیا۔ پرانا ریکارڈ برقرار ہے۔')}
function keyFor(){return $('attendanceDate').value+'|'+$('prayerSelect').value}
function renderAttendance(){if(!$('attendanceDate').value)$('attendanceDate').value=today();const key=keyFor(),values=db.attendance[key]||{};const el=$('attendanceList');el.innerHTML='';const activeStudents=db.students.filter(s=>!s.archived);if(!activeStudents.length){el.innerHTML='<div class="panel muted">کوئی فعال طالب علم موجود نہیں۔</div>';return}const q=($('attendanceSearch')?.value||'').trim().toLocaleLowerCase();activeStudents.forEach(s=>{const row=document.createElement('div');row.className='attendance-item'+(values[s.id]==='حاضر'?' scanned':'');row.innerHTML=`<strong>${esc(s.name)}</strong><label><input type="checkbox" data-student="${esc(s.id)}" ${values[s.id]==='حاضر'?'checked':''}> حاضر</label>`;row.hidden=!!q&&!s.name.toLocaleLowerCase().includes(q);el.append(row)})}
$('attendanceDate').value=today();$('attendanceDate').addEventListener('change',renderAttendance);$('prayerSelect').addEventListener('change',renderAttendance);$('attendanceSearch').addEventListener('input',renderAttendance);
$('saveAttendance').onclick=async()=>{const key=keyFor(),[date,prayer]=key.split('|');const values={...(db.attendance[key]||{})},changed={};document.querySelectorAll('[data-student]').forEach(c=>{const status=c.checked?'حاضر':'غیر حاضر';values[c.dataset.student]=status;changed[c.dataset.student]=status});if(activeMosqueId){if(!cloudReady){alert('آن لائن ریکارڈ ابھی لوڈ ہو رہا ہے۔');return}try{const firestore=window.atifFirebase.firestore,col=firestore.collection('mosques').doc(activeMosqueId).collection('attendance'),batch=firestore.batch();Object.entries(changed).forEach(([childId,status])=>{const id=encodeURIComponent(date+'__'+prayer+'__'+childId);batch.set(col.doc(id),{childId,date,prayer,status,updatedAt:firebase.firestore.FieldValue.serverTimestamp()})});if(Object.keys(changed).length)await batch.commit()}catch(error){console.error('Save attendance:',error);alert('حاضری Firebase میں محفوظ نہیں ہو سکی۔');return}}db.attendance[key]=values;save();alert(activeMosqueId?'حاضری Firebase میں محفوظ ہو گئی۔':'حاضری صرف اسی موبائل میں محفوظ ہوئی؛ آن لائن کے لیے استاد لاگ اِن کریں۔')};
function renderReports(){const sel=$('reportStudent');const old=sel.value;sel.innerHTML='<option value="">طالب علم منتخب کریں</option>'+db.students.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}${s.archived?' (غیر فعال)':''}</option>`).join('');if(db.students.some(s=>s.id===old))sel.value=old;if(!$('reportMonth').value)$('reportMonth').value=today().slice(0,7);updateReport()}
function selectedMonthlyReport(){const s=db.students.find(x=>x.id===$('reportStudent').value),month=$('reportMonth').value;if(!s||!/^\d{4}-\d{2}$/.test(month))return null;const rows=[];const byPrayer={};prayers.forEach(p=>byPrayer[p]={present:0,absent:0});Object.entries(db.attendance).forEach(([key,vals])=>{const [date,prayer]=key.split('|');const status=vals[s.id];if(date?.startsWith(month)&&status&&(status==='حاضر'||status==='غیر حاضر')){rows.push({date,prayer,status});if(byPrayer[prayer])byPrayer[prayer][status==='حاضر'?'present':'absent']++}});rows.sort((a,b)=>a.date.localeCompare(b.date)||prayers.indexOf(a.prayer)-prayers.indexOf(b.prayer));return{student:s,month,rows,byPrayer,present:rows.filter(x=>x.status==='حاضر').length,absent:rows.filter(x=>x.status==='غیر حاضر').length}}
function updateReport(){const report=selectedMonthlyReport();if(!report){$('reportResult').textContent='رپورٹ دیکھنے کے لیے طالب علم اور درست مہینہ منتخب کریں۔';return}const {student:s,month,present,absent,byPrayer,rows}=report;const detail=rows.length?`<h4>روزانہ حاضری کی تفصیل</h4><div class="report-table-wrap"><table class="report-table"><thead><tr><th>تاریخ</th><th>نماز</th><th>حاضری</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.date)}</td><td>${esc(x.prayer)}</td><td>${esc(x.status)}</td></tr>`).join('')}</tbody></table></div>`:'<p>اس مہینے میں حاضری کا کوئی ریکارڈ موجود نہیں۔</p>';$('reportResult').innerHTML=`<h3>${esc(s.name)}</h3><p>مہینہ: ${esc(month)}</p><p>کل حاضر: <b>${present}</b>　 غیر حاضر: <b>${absent}</b></p><hr>${prayers.map(p=>`<p>${p}: حاضر ${byPrayer[p].present}، غیر حاضر ${byPrayer[p].absent}</p>`).join('')}<hr>${detail}`}
function csvCell(value){const text=String(value??'');const first=text.trimStart().charAt(0);const safe=first&&'=+-@'.includes(first)?"'"+text:text;return '"'+safe.replace(/"/g,'""')+'"'}
$('exportStudentReport').onclick=()=>{const report=selectedMonthlyReport();if(!report){alert('پہلے طالب علم اور مہینہ منتخب کریں۔');return}const rows=[['طالب علم',report.student.name],['مہینہ',report.month],['کل حاضر',report.present],['کل غیر حاضر',report.absent],[],['تاریخ','نماز','حاضری']];report.rows.forEach(x=>rows.push([x.date,x.prayer,x.status]));const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='atif-namaz-'+report.month+'-report.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('printStudentReport').onclick=()=>{if(!selectedMonthlyReport()){alert('پہلے طالب علم اور مہینہ منتخب کریں۔');return}const clean=()=>document.body.classList.remove('report-print');window.addEventListener('afterprint',clean,{once:true});document.body.classList.add('report-print');window.print();setTimeout(clean,30000)}
$('reportStudent').addEventListener('change',updateReport);$('reportMonth').addEventListener('change',updateReport);
$('settingsForm').addEventListener('submit',async e=>{e.preventDefault();const name=$('mosqueName').value.trim();if(activeMosqueId){if(!cloudReady){alert('آن لائن ریکارڈ ابھی مکمل طور پر لوڈ نہیں ہوا۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔');return}try{await window.atifFirebase.firestore.collection('mosques').doc(activeMosqueId).update({name})}catch(error){console.error('Update mosque name:',error);alert('مسجد کا نام آن لائن محفوظ نہیں ہو سکا۔');return}}db.mosque=name;save();alert(activeMosqueId?'مسجد کا نام Firebase میں محفوظ ہو گیا۔':'مسجد کا نام صرف اسی موبائل میں محفوظ ہوا۔')});
function renderTeacherPhoto(){['teacherPhotoPreview','teacherPhotoPreviewSettings'].forEach(id=>{const img=$(id);if(!img)return;if(db.teacherPhoto){img.src=db.teacherPhoto;img.hidden=false}else{img.removeAttribute('src');img.hidden=true}});const empty=$('teacherPhotoEmpty');if(empty)empty.hidden=!!db.teacherPhoto;const download=$('downloadTeacherPhoto');if(download)download.disabled=!db.teacherPhoto;const remove=$('removeTeacherPhoto');if(remove)remove.disabled=!db.teacherPhoto}
$('changeTeacherPhoto').onclick=()=>$('teacherPhotoInput').click();
$('downloadTeacherPhoto').onclick=()=>{if(!db.teacherPhoto){alert('پہلے استاد کی تصویر منتخب کریں۔');return}const a=document.createElement('a');a.href=db.teacherPhoto;a.download='ustad-photo.jpg';document.body.appendChild(a);a.click();a.remove()};
$('teacherPhotoInput').addEventListener('change',e=>{const file=e.target.files?.[0];if(!file)return;if(!file.type.startsWith('image/')){alert('براہِ کرم تصویر کی فائل منتخب کریں۔');e.target.value='';return}if(file.size>8*1024*1024){alert('تصویر 8 MB سے کم ہونی چاہیے۔');e.target.value='';return}const reader=new FileReader();reader.onload=()=>{const source=new Image();source.onload=()=>{const size=240,canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;const ctx=canvas.getContext('2d'),side=Math.min(source.width,source.height),sx=(source.width-side)/2,sy=(source.height-side)/2;ctx.drawImage(source,sx,sy,side,side,0,0,size,size);const previousPhoto=db.teacherPhoto;db.teacherPhoto=canvas.toDataURL('image/jpeg',0.76);try{save();alert('آپ کی تصویر صرف اسی موبائل/براؤزر میں محفوظ ہوئی ہے۔')}catch(err){db.teacherPhoto=previousPhoto;renderTeacherPhoto();alert('تصویر محفوظ نہیں ہو سکی۔ باقی ریکارڈ محفوظ رکھا گیا ہے۔')}e.target.value=''};source.onerror=()=>alert('تصویر کھولی نہیں جا سکی۔');source.src=reader.result};reader.readAsDataURL(file)});
$('removeTeacherPhoto').onclick=()=>{if(!db.teacherPhoto)return;if(confirm('کیا آپ اپنی تصویر اس موبائل سے ہٹانا چاہتے ہیں؟')){const previousPhoto=db.teacherPhoto;db.teacherPhoto='';try{save();$('teacherPhotoInput').value='';alert('صرف استاد کی تصویر ہٹا دی گئی؛ باقی ریکارڈ محفوظ ہے۔')}catch(err){db.teacherPhoto=previousPhoto;renderTeacherPhoto();alert('تصویر نہیں ہٹ سکی۔ باقی ریکارڈ محفوظ رکھا گیا ہے۔')}}};
function showTransferMosqueId(){
  const field=$('transferMosqueId');
  if(field) field.value=activeMosqueId||'';
}
$('copyTransferMosqueId').onclick=()=>{
  if(!activeMosqueId){$('teacherTransferStatus').textContent='پہلے فعال استاد کے اکاؤنٹ سے لاگ اِن کریں۔';return}
  if(navigator.clipboard?.writeText){navigator.clipboard.writeText(activeMosqueId).then(()=>$('teacherTransferStatus').textContent='مسجد کا شناختی کوڈ کاپی ہو گیا۔').catch(()=>$('teacherTransferStatus').textContent='کوڈ کاپی نہیں ہوا؛ اسے خانے سے خود نقل کریں۔')}
  else $('teacherTransferStatus').textContent='کوڈ اوپر دکھائی دے رہا ہے؛ اسے خود نقل کریں۔';
};
$('nominateTeacherButton').onclick=async()=>{
  const user=window.atifFirebase?.auth?.currentUser;
  const firestore=window.atifFirebase?.firestore;
  const email=$('nomineeTeacherEmail').value.trim();
  const name=$('nomineeTeacherName').value.trim();
  const isGoogleTeacher=!!user&&user.emailVerified===true&&user.providerData?.some(provider=>provider.providerId==='google.com');
  if(!user?.uid||!activeMosqueId||!firestore||!isGoogleTeacher){$('teacherTransferStatus').textContent='صرف تصدیق شدہ Google اکاؤنٹ والا فعال استاد نامزدگی کر سکتا ہے۔';return}
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ $('teacherTransferStatus').textContent='نئے استاد کا درست Google ای میل درج کریں۔';return}
  if(email===user.email){$('teacherTransferStatus').textContent='اپنا ہی Google اکاؤنٹ دوبارہ نامزد نہیں کیا جا سکتا۔';return}
  if(!name){$('teacherTransferStatus').textContent='نئے استاد کا نام درج کریں۔';return}
  if(!confirm('کیا آپ اس Google ای میل والے استاد کو اسی مسجد کی ذمہ داری کے لیے نامزد کرنا چاہتے ہیں؟ موجودہ استاد کی اجازت قبولیت تک برقرار رہے گی۔'))return;
  const button=$('nominateTeacherButton');button.disabled=true;
  try{
    await firestore.collection('mosques').doc(activeMosqueId).update({
      pendingTeacherPhone:null,
      pendingTeacherEmail:email,
      transferRequestedAt:firebase.firestore.FieldValue.serverTimestamp(),
      pendingTeacherName:name,
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    $('teacherTransferStatus').textContent='نامزدگی محفوظ ہو گئی۔ مسجد کا شناختی کوڈ نئے استاد کو دیں؛ وہ نامزد کردہ Google اکاؤنٹ سے لاگ اِن کرکے قبول کرے گا۔';
  }catch(error){
    console.error('Teacher nomination:',error);
    $('teacherTransferStatus').textContent=error.code==='permission-denied'?'صرف موجودہ فعال استاد نامزدگی کر سکتا ہے۔ Firebase Rules کی اجازت چیک کریں۔':'نامزدگی محفوظ نہیں ہو سکی؛ انٹرنیٹ چیک کرکے دوبارہ کوشش کریں۔';
  }finally{button.disabled=false}
};
$('acceptTeacherTransferButton').onclick=async()=>{
  const generation=authSessionGeneration;
  const user=window.atifFirebase?.auth?.currentUser;
  const firestore=window.atifFirebase?.firestore;
  const mosqueId=$('acceptTransferMosqueId').value.trim();
  const name=$('acceptTransferTeacherName').value.trim();
  const isGoogleTeacher=!!user&&user.emailVerified===true&&user.providerData?.some(provider=>provider.providerId==='google.com');
  if(!user?.uid||!isGoogleTeacher||!user.email){$('teacherTransferStatus').textContent='پہلے نامزد کردہ Google اکاؤنٹ سے تصدیق کرکے لاگ اِن کریں۔';return}
  if(!firestore){$('teacherTransferStatus').textContent='Firebase دستیاب نہیں۔';return}
  if(!/^[A-Za-z0-9_-]{10,80}$/.test(mosqueId)){ $('teacherTransferStatus').textContent='مسجد کا درست شناختی کوڈ درج کریں۔';return}
  if(!name){$('teacherTransferStatus').textContent='اپنا نام درج کریں۔';return}
  if(!confirm('کیا آپ اس مسجد کی استاد کی ذمہ داری قبول کرتے ہیں؟ قبول کرنے کے بعد سابق استاد کی ترمیمی اجازت ختم ہو جائے گی۔'))return;
  const button=$('acceptTeacherTransferButton');button.disabled=true;
  try{
    const batch=firestore.batch();
    const mosqueRef=firestore.collection('mosques').doc(mosqueId);
    const profileRef=firestore.collection('teacherProfiles').doc(user.uid);
    batch.update(mosqueRef,{
      activeTeacherUid:user.uid,
      pendingTeacherPhone:null,
      pendingTeacherEmail:null,
      pendingTeacherName:null,
      teacherName:name,
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    batch.set(profileRef,{
      mosqueId,
      authProvider:'google.com',
      createdAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    await batch.commit();
    if(generation!==authSessionGeneration||window.atifFirebase?.auth?.currentUser?.uid!==user.uid)return;
    activeMosqueId=mosqueId;
    startMosqueRecordSync(activeMosqueId);
    db.teacherName=name;
    try{localStorage.setItem(KEY,JSON.stringify(db))}catch(error){console.warn('Local display cache was not updated:',error)}
    render();
    showTransferMosqueId();
    $('teacherTransferStatus').textContent='الحمدللہ! آپ نے مسجد کی ذمہ داری قبول کر لی۔ سابقہ ریکارڈ اسی مسجد میں برقرار ہے۔';
    teacherAuthStatus('آپ اب اس مسجد کے فعال استاد ہیں۔');
  }catch(error){
    console.error('Accept teacher transfer:',error);
    $('teacherTransferStatus').textContent=error.code==='permission-denied'?'یہ Google ای میل نامزد نہیں، نام درست نہیں، یا نامزدگی پہلے ہی قبول/منسوخ ہو چکی ہے۔ اسی Google اکاؤنٹ سے کوشش کریں جسے موجودہ استاد نے نامزد کیا تھا۔':'تبدیلی مکمل نہیں ہوئی؛ مسجد شناختی کوڈ اور انٹرنیٹ چیک کریں۔';
  }finally{button.disabled=false}
};
$('saveTeacherDemo').onclick=()=>{db.mosquePhone=$('mosquePhone').value.trim();db.teacherName=$('nextTeacherName').value.trim()||$('teacherName').value.trim();$('nextTeacherName').value='';save();alert('نمونہ معلومات اسی موبائل میں محفوظ ہو گئیں۔ حقیقی استاد کی تبدیلی Firebase میں محفوظ ہوگی۔')};
// کیو آر اسکینر: یہ مقامی ڈیمو شناختی کوڈ پڑھتا ہے؛ محفوظ آن لائن تصدیق Firebase کے بعد ہوگی۔
let cameraStream=null,scanTimer=null,detector=null,lastScan='',cameraGeneration=0;
function stopCamera(){cameraGeneration++;if(scanTimer)clearInterval(scanTimer);scanTimer=null;if(cameraStream)cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null;$('cameraPreview').srcObject=null;$('startScan').disabled=false;$('stopScan').disabled=true}
$('startScan').onclick=async()=>{if(!('BarcodeDetector'in window)){ $('scanStatus').textContent='اس براؤزر میں کیو آر اسکیننگ دستیاب نہیں۔ Chrome کے تازہ ورژن میں دوبارہ کوشش کریں۔';return}const generation=++cameraGeneration;$('startScan').disabled=true;try{detector=new BarcodeDetector({formats:['qr_code']});const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(generation!==cameraGeneration){stream.getTracks().forEach(t=>t.stop());return}cameraStream=stream;$('cameraPreview').srcObject=stream;await $('cameraPreview').play();if(generation!==cameraGeneration){stream.getTracks().forEach(t=>t.stop());return}$('stopScan').disabled=false;$('scanStatus').textContent='کیو آر کو کیمرے کے سامنے لائیں۔ نماز منتخب رہے گی۔';scanTimer=setInterval(async()=>{if(generation!==cameraGeneration)return;try{const codes=await detector.detect($('cameraPreview'));if(generation!==cameraGeneration||!codes.length)return;const raw=codes[0].rawValue||'';if(raw===lastScan)return;lastScan=raw;handleScannedCode(raw);setTimeout(()=>{lastScan=''},1300)}catch{}},450)}catch(e){if(generation===cameraGeneration){$('scanStatus').textContent='کیمرہ نہیں کھل سکا۔ براہِ کرم کیمرے کی اجازت دیں اور HTTPS ویب سائٹ استعمال کریں۔';stopCamera()}}};
$('stopScan').onclick=stopCamera;
async function handleScannedCode(raw){let id=null;if(raw.startsWith('ATIF-CHILD:')){const parts=raw.split(':');if(parts.length!==3||!activeMosqueId||parts[1]!==activeMosqueId){$('scanStatus').textContent='یہ QR کسی دوسری مسجد کا ہے یا مسجد لاگ اِن نہیں ہے۔';return}id=parts[2]}else if(raw.startsWith('ATIF-DEMO:')){if(activeMosqueId){$('scanStatus').textContent='نمونے والا QR آن لائن مسجد کے ریکارڈ میں استعمال نہیں ہو سکتا؛ مسجد والا نیا QR استعمال کریں۔';return}id=raw.slice('ATIF-DEMO:'.length)}if(id){const s=db.students.find(x=>x.id===id);if(!s){$('scanStatus').textContent='یہ کیو آر اس مسجد کی طلبہ فہرست میں نہیں ملا۔';return}if(s.archived){$('scanStatus').textContent='یہ طالب علم غیر فعال ہے؛ پہلے اسے دوبارہ فعال کریں۔';return}const key=keyFor(),[date,prayer]=key.split('|');db.attendance[key]=db.attendance[key]||{};if(db.attendance[key][id]==='حاضر'){$('scanStatus').textContent=s.name+' — اس نماز کی حاضری پہلے ہی درج ہے۔';return}if(activeMosqueId){if(!cloudReady){$('scanStatus').textContent='آن لائن ریکارڈ ابھی لوڈ ہو رہا ہے۔';return}try{const ref=window.atifFirebase.firestore.collection('mosques').doc(activeMosqueId).collection('attendance').doc(encodeURIComponent(date+'__'+prayer+'__'+id));await ref.set({childId:id,date,prayer,status:'حاضر',updatedAt:firebase.firestore.FieldValue.serverTimestamp()})}catch(error){console.error('QR attendance:',error);$('scanStatus').textContent='حاضری آن لائن محفوظ نہیں ہو سکی۔';return}}db.attendance[key][id]='حاضر';save();$('scanStatus').textContent='حاضری درج ہوگئی: '+s.name+' — '+$('prayerSelect').value;return}if(/^https?:\/\//i.test(raw)){$('manualLink').value=raw;$('scanStatus').textContent='ویب لنک اسکین ہوگیا۔ لنک کھولنے کے لیے نیچے بٹن دبائیں۔';return}$('scanStatus').textContent='کوڈ پڑھا گیا، مگر یہ اس نمونے کا طالب علم QR یا ویب لنک نہیں ہے۔'}
$('openLink').onclick=()=>{const value=$('manualLink').value.trim();try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol))throw Error();window.open(u.href,'_blank','noopener')}catch{$('scanStatus').textContent='درست ویب لنک درج کریں، مثلاً https://example.com'}};
function isValidAttendanceDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [year,month,day]=value.split('-').map(Number);const date=new Date(Date.UTC(year,month-1,day));return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day}
async function confirmParentMessage(messageId){const message=(db.messages||[]).find(item=>item.id===messageId);if(!message||message.status!=='pending'||!activeMosqueId)return;const isAttendanceNotice=message.prayer&&message.attendanceDate&&(message.type.includes('گھر میں نماز')||message.type.includes('دوسری مسجد میں نماز'));if(isAttendanceNotice&&!prayers.includes(message.prayer)){alert('نماز کی تفصیل درست نہیں؛ حاضری تبدیل نہیں کی گئی۔');return}if(isAttendanceNotice&&!isValidAttendanceDate(message.attendanceDate)){alert('تاریخ درست نہیں؛ حاضری تبدیل نہیں کی گئی۔');return}if(!confirm(isAttendanceNotice?'کیا اس اطلاع کی تصدیق کرکے منتخب نماز کی حاضری حاضر درج کریں؟':'کیا اس اطلاع کی تصدیق کریں؟'))return;try{const base=window.atifFirebase.firestore.collection('mosques').doc(activeMosqueId),batch=window.atifFirebase.firestore.batch();batch.update(base.collection('messages').doc(messageId),{status:'confirmed',reviewedAt:firebase.firestore.FieldValue.serverTimestamp()});if(isAttendanceNotice){const attendanceId=encodeURIComponent(message.attendanceDate+'__'+message.prayer+'__'+message.studentId);batch.set(base.collection('attendance').doc(attendanceId),{childId:message.studentId,date:message.attendanceDate,prayer:message.prayer,status:'حاضر',updatedAt:firebase.firestore.FieldValue.serverTimestamp()})}await batch.commit();alert(isAttendanceNotice?'اطلاع منظور ہوگئی اور حاضری درج ہوگئی۔':'اطلاع کی تصدیق ہوگئی۔')}catch(error){console.error('Confirm parent message:',error);alert('تصدیق محفوظ نہیں ہو سکی؛ حاضری میں تبدیلی نہیں کی گئی۔')}}
async function rejectParentMessage(messageId){const message=(db.messages||[]).find(item=>item.id===messageId);if(!message||message.status!=='pending'||!activeMosqueId)return;if(!confirm('کیا آپ اس اطلاع کو نامنظور کرنا چاہتے ہیں؟ اس سے حاضری درج یا تبدیل نہیں ہوگی۔'))return;try{const ref=window.atifFirebase.firestore.collection('mosques').doc(activeMosqueId).collection('messages').doc(messageId);await ref.update({status:'rejected',reviewedAt:firebase.firestore.FieldValue.serverTimestamp()});alert('اطلاع نامنظور ہوگئی۔ حاضری میں کوئی تبدیلی نہیں کی گئی۔')}catch(error){console.error('Reject parent message:',error);alert('اطلاع نامنظور محفوظ نہیں ہو سکی۔')}}
function renderMessages(){pruneExpiredMessages(true);const sel=$('messageStudent'),old=sel.value;sel.innerHTML='<option value="">طالب علم منتخب کریں</option>'+db.students.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');if(db.students.some(s=>s.id===old))sel.value=old;const el=$('messageList');el.innerHTML='';(db.messages||[]).slice().reverse().forEach(m=>{const s=db.students.find(x=>x.id===m.studentId);const d=document.createElement('div');d.className='message-item';const details=[m.attendanceDate,m.prayer].filter(Boolean).join(' — ');const status=m.status==='pending'?'استاد کی تصدیق درکار':m.status==='confirmed'?'استاد نے منظور کر دیا':m.status==='rejected'?'استاد نے نامنظور کر دیا':'محفوظ شدہ';d.innerHTML=`<strong>${esc(s?.name||'نامعلوم طالب علم')} — ${esc(m.type)}</strong><p>${esc(m.text)}</p><small>${esc(details?details+' — ':'')}${esc(m.date)} — ${status}</small>`;if(m.status==='pending'&&activeMosqueId){const isAttendanceNotice=m.prayer&&m.attendanceDate&&(m.type.includes('گھر میں نماز')||m.type.includes('دوسری مسجد میں نماز'));const approve=document.createElement('button');approve.type='button';approve.className='secondary';approve.textContent=isAttendanceNotice?'حاضری منظور کریں':'اطلاع منظور کریں';approve.onclick=()=>confirmParentMessage(m.id);const reject=document.createElement('button');reject.type='button';reject.className='secondary';reject.textContent='نامنظور کریں';reject.onclick=()=>rejectParentMessage(m.id);d.append(approve,reject)}el.append(d)});if(!el.children.length)el.innerHTML='<div class="panel muted">ابھی کوئی پیغام موجود نہیں۔</div>'}
function renderParentPreview(){const el=$('parentChildrenPreview');el.innerHTML='';if(!db.students.length){el.innerHTML='<div class="muted">بچے شامل کرنے کے بعد یہاں منسلک بچوں کی رپورٹ کا نمونہ دکھے گا۔</div>';return}db.students.forEach(s=>{const d=document.createElement('div');d.className='student-item';d.innerHTML=`<strong>${esc(s.name)}</strong><span class="muted">الگ رپورٹ</span>`;el.append(d)})}
// استاد کا بنیادی لاگ اِن Google Sign-In ہے؛ والدین کا فون OTP الگ برقرار ہے۔
function setTeacherAppAccess(allowed){
  const gate=$('teacherLoginGate'),shell=$('appShell'),profile=$('teacherProfilePage');
  if(shell)shell.hidden=!allowed;
  if(profile)profile.hidden=true;
  if(allowed){
    if(gate)gate.hidden=true;
    const entry=$('entryChoice'),parent=$('parentLoginGate');
    if(entry)entry.hidden=true;
    if(parent)parent.hidden=true;
  }
  document.body.classList.toggle('teacher-app-locked',!allowed);
}
function mountTeacherLogin(){
  const loginButton=$('mosqueLoginDemo');
  const resumeButton=$('resumeTeacherSession');
  const status=$('teacherAuthStatus');
  const sourcePanel=loginButton?.closest('.panel');
  const host=$('teacherLoginPanelHost');
  if(host&&sourcePanel&&!host.querySelector('.teacher-google-login-panel')){
    const loginPanel=document.createElement('div');
    loginPanel.className='panel form-grid teacher-google-login-panel';
    const heading=document.createElement('h3');
    heading.textContent='استاد کا محفوظ Google لاگ اِن';
    loginPanel.append(heading);
    [loginButton,resumeButton,status].forEach(element=>{if(element)loginPanel.append(element)});
    host.append(loginPanel);
  }
  // First-time mosque registration belongs on the teacher login page, not inside
  // the protected dashboard (which is intentionally hidden until mapping succeeds).
  const createPanel=$('createMosquePanel');
  if(host&&createPanel&&!host.contains(createPanel))host.append(createPanel);
  setTeacherAppAccess(false);
}
function mountTeacherProfile(){
  const open=$('teacherProfileOpen'),back=$('teacherProfileBack'),settings=$('teacherProfileSettings');
  open?.addEventListener('click',()=>{
    const user=window.atifFirebase?.auth?.currentUser;
    const isGoogle=!!user?.emailVerified&&user.providerData?.some(provider=>provider.providerId==='google.com');
    if(!isGoogle||!activeMosqueId)return;
    $('teacherProfileName').textContent=user.displayName||'استاد';
    $('teacherProfileEmail').textContent=user.email||'Google اکاؤنٹ';
    $('teacherProfileStatus').textContent='تصدیق شدہ استاد اکاؤنٹ';
    $('appShell').hidden=true;
    $('teacherProfilePage').hidden=false;
    document.body.classList.remove('teacher-app-locked');
  });
  back?.addEventListener('click',()=>{
    $('teacherProfilePage').hidden=true;
    $('appShell').hidden=false;
  });
  settings?.addEventListener('click',()=>{
    $('teacherProfilePage').hidden=true;
    $('appShell').hidden=false;
    show('settings');
  });
}
function updateTeacherAccount(user,status){
  const bar=$('teacherAccountBar');
  if(!bar)return;
  const isGoogle=!!user?.emailVerified&&user.providerData?.some(provider=>provider.providerId==='google.com');
  bar.hidden=!isGoogle;
  const logout=$('signOutAccount');if(logout)logout.hidden=!isGoogle;
  $('teacherAccountName').textContent=user?.displayName||'استاد';
  $('teacherAccountEmail').textContent=user?.email||'Google اکاؤنٹ';
  $('teacherAccountStatus').textContent=status||'Google اکاؤنٹ لاگ اِن ہے';
}
function showEntryRoute(route){
  const entry=$('entryChoice'),teacher=$('teacherLoginGate'),parent=$('parentLoginGate');
  if(entry)entry.hidden=route!=='home';
  if(teacher)teacher.hidden=route!=='teacher';
  if(parent)parent.hidden=route!=='parent';
  const shell=$('appShell');
  if(shell)shell.hidden=true;
  document.body.classList.toggle('teacher-app-locked',route!=='app');
}
function mountSeparateEntryPaths(){
  const parentPanel=$('parentLoginDemo')?.closest('.panel');
  const parentHost=$('parentLoginPanelHost'),dashboardHost=$('parentDashboardHost');
  if(parentPanel&&parentHost&&!parentHost.contains(parentPanel)){
    const loginPanel=document.createElement('div');loginPanel.className='panel form-grid parent-otp-panel';
    const heading=parentPanel.querySelector('h3');if(heading)loginPanel.append(heading);
    ['parentLoginPhone','parentLoginDemo','parent-recaptcha-container','parentOtpWrap','verifyParentOtp','activateParentSession','parentAuthStatus'].forEach(id=>{const el=$(id);if(el)loginPanel.append(el)});
    parentHost.append(loginPanel);
    if(dashboardHost){
      const qr=$('parentQrPanel');if(qr)dashboardHost.append(qr);
      const note=Array.from(parentPanel.querySelectorAll('p')).find(el=>el.textContent.includes('والدین صرف منسلک بچوں'));if(note)dashboardHost.append(note);
      const heading2=Array.from(parentPanel.querySelectorAll('h3')).find(el=>el.textContent.includes('منسلک بچوں'));if(heading2)dashboardHost.append(heading2);
      const preview=$('parentChildrenPreview');if(preview)dashboardHost.append(preview);
      const messages=$('sendParentMessage')?.closest('.panel');if(messages)dashboardHost.append(messages);
    }
  }
  $('chooseTeacherPath')?.addEventListener('click',()=>showEntryRoute('teacher'));
  $('chooseParentPath')?.addEventListener('click',()=>showEntryRoute('parent'));
  $('backToEntryFromTeacher')?.addEventListener('click',()=>showEntryRoute('home'));
  $('backToEntryFromParent')?.addEventListener('click',()=>showEntryRoute('home'));
  $('parentDashboardBack')?.addEventListener('click',async()=>{
    const user=window.atifFirebase?.auth?.currentUser;
    if(parentSessionActive||user?.phoneNumber){
      try{
        await window.atifFirebase.auth.signOut();
      }catch(error){
        console.error('Parent back sign out:',error);
        parentStatus('لاگ آؤٹ مکمل نہیں ہو سکا۔ والدین کا صفحہ کھلا رہے گا؛ دوبارہ کوشش کریں۔');
        return;
      }
      stopParentQrCamera();parentSessionActive=false;parentLinkedChildren=[];renderParentChildren();$('parentQrPanel').hidden=true;
    }
    $('parentDashboardPage').hidden=true;showEntryRoute('home');
  });
  $('parentDashboardLogout')?.addEventListener('click',async()=>{
    if(!window.atifFirebase?.auth?.currentUser?.phoneNumber)return;
    try{
      await window.atifFirebase.auth.signOut();
    }catch(error){
      console.error('Parent sign out:',error);
      parentStatus('لاگ آؤٹ مکمل نہیں ہو سکا۔ والدین کا صفحہ کھلا رہے گا؛ دوبارہ کوشش کریں۔');
      return;
    }
    stopParentQrCamera();parentSessionActive=false;parentLinkedChildren=[];renderParentChildren();
    $('parentDashboardPage').hidden=true;$('parentQrPanel').hidden=true;
    showEntryRoute('home');
    parentStatus('لاگ آؤٹ ہو گیا۔ دوبارہ داخل ہونے کے لیے OTP تصدیق کریں۔');
  });
  showEntryRoute('home');
  const splash=$('appSplash');
  if(splash){window.setTimeout(()=>{splash.hidden=true;},1300)}
}
mountSeparateEntryPaths();
mountTeacherLogin();
mountTeacherProfile();
function teacherAuthStatus(message){
  $('teacherAuthStatus').textContent=message;
  const status=$('teacherAuthStatus');
  if(status)status.dataset.state=/کامیاب|الحمدللہ|منسلک ہے/.test(message)?'success':'info';
}
let activeMosqueId=null;
showTransferMosqueId();
let authSessionGeneration=0;
let cloudReady=false;
let cloudUnsubscribers=[];
let mosqueSyncGeneration=0;
function stopMosqueRecordSync(){mosqueSyncGeneration++;cloudUnsubscribers.forEach(unsub=>{try{unsub()}catch{}});cloudUnsubscribers=[];cloudReady=false}
function handleMosqueSyncError(error,section){
  console.error(section+' listener:',error);
  cloudReady=false;
  if(error?.code==='permission-denied'){
    stopMosqueRecordSync();
    activeMosqueId=null;
    teacherAuthStatus('اس مسجد تک استاد کی اجازت اب فعال نہیں۔ محفوظ ریکارڈ کی ترمیم روک دی گئی ہے؛ اگر آپ نئے استاد ہیں تو اپنے OTP اکاؤنٹ سے دوبارہ کردار منتخب کریں۔');
    return true;
  }
  teacherAuthStatus(section+' کا آن لائن ریکارڈ نہیں پڑھا جا سکا۔ آن لائن تبدیلیاں روک دی گئی ہیں؛ انٹرنیٹ اور Firebase Rules چیک کریں۔');
  return false;
}
function startMosqueRecordSync(mosqueId){
  stopMosqueRecordSync();
  const generation=mosqueSyncGeneration;
  const firestore=window.atifFirebase?.firestore;
  if(!firestore||!mosqueId)return;
  let childrenReady=false,attendanceReady=false,messagesReady=false,syncFailed=false;
  const base=firestore.collection('mosques').doc(mosqueId);
  const ready=()=>{cloudReady=!syncFailed&&childrenReady&&attendanceReady&&messagesReady;if(cloudReady)teacherAuthStatus('آن لائن ریکارڈ منسلک ہے۔ طلبہ، حاضری اور پیغامات Firebase سے ہم وقت ہو رہے ہیں۔')};
  const failSync=(error,section)=>{syncFailed=true;cloudReady=false;handleMosqueSyncError(error,section)};
  cloudUnsubscribers.push(base.collection('children').onSnapshot(snapshot=>{
    if(generation!==mosqueSyncGeneration)return;
    db.students=snapshot.docs.map(doc=>{const x=doc.data();return{id:doc.id,name:x.name||'',short:shortName(x.name||''),father:x.father||'',phone:x.contactPhone||'',guardianPhones:Array.isArray(x.guardianPhones)?x.guardianPhones:[],archived:x.archived===true,serial:x.serial||'',created:x.created||''}}).sort((x,y)=>(Number(x.serial)||0)-(Number(y.serial)||0));
    childrenReady=true;ready();try{localStorage.setItem(KEY,JSON.stringify(db))}catch(error){console.warn('Local cache update failed:',error)}render();
  },error=>{if(generation===mosqueSyncGeneration)failSync(error,'طلبہ')}));
  cloudUnsubscribers.push(base.collection('attendance').onSnapshot(snapshot=>{
    if(generation!==mosqueSyncGeneration)return;
    const attendance={};snapshot.docs.forEach(doc=>{const x=doc.data();if(!x.date||!x.prayer||!x.childId)return;const key=x.date+'|'+x.prayer;attendance[key]=attendance[key]||{};attendance[key][x.childId]=x.status==='حاضر'?'حاضر':'غیر حاضر'});
    db.attendance=attendance;attendanceReady=true;ready();try{localStorage.setItem(KEY,JSON.stringify(db))}catch(error){console.warn('Local cache update failed:',error)}render();
  },error=>{if(generation===mosqueSyncGeneration)failSync(error,'حاضری')}));
  cloudUnsubscribers.push(base.collection('messages').onSnapshot(snapshot=>{
    if(generation!==mosqueSyncGeneration)return;
    db.messages=snapshot.docs.map(doc=>{const x=doc.data();return{id:doc.id,studentId:x.childId||x.studentId||'',type:x.type||'عام پیغام',text:x.text||'',date:x.date||'',attendanceDate:x.attendanceDate||'',prayer:x.prayer||'',createdAt:x.createdAt?.toMillis?x.createdAt.toMillis():Number(x.createdAt)||0,status:x.status||'teacher-note'}}).sort((a,b)=>a.createdAt-b.createdAt);
    messagesReady=true;ready();try{localStorage.setItem(KEY,JSON.stringify(db))}catch(error){console.warn('Local cache update failed:',error)}renderMessages();
  },error=>{if(generation===mosqueSyncGeneration)failSync(error,'پیغامات')}));
}
async function resolveTeacherMosque(user){
  const generation=authSessionGeneration;
  const firestore=window.atifFirebase?.firestore;
  if(!firestore||!user?.uid){teacherAuthStatus('Firebase اکاؤنٹ دستیاب نہیں۔ دوبارہ لاگ اِن کریں۔');return}
  try{
    const profileSnap=await firestore.collection('teacherProfiles').doc(user.uid).get();
    if(generation!==authSessionGeneration||window.atifFirebase?.auth?.currentUser?.uid!==user.uid)return;
    if(!profileSnap.exists){
      // Do not treat an unknown Google UID as a new teacher automatically.
      // Legacy Phone Auth teachers must link providers or complete an approved migration
      // before a new mosque can be created, otherwise their existing mosque may be duplicated.
      // A verified Google UID with no profile may start first-time onboarding.
      // Existing teachers must never use this path: they must link the old UID first.
      const hasGoogleProvider=user.emailVerified===true&&user.providerData?.some(provider=>provider.providerId==='google.com');
      $('createMosquePanel').hidden=!hasGoogleProvider;
      if(hasGoogleProvider){
        teacherAuthStatus('یہ Google اکاؤنٹ ابھی کسی مسجد سے منسلک نہیں۔ اگر آپ پہلے سے استاد ہیں تو نئی مسجد نہ بنائیں؛ پہلے پرانے استاد کا اکاؤنٹ محفوظ طریقے سے لنک کرنا ضروری ہے۔ اگر یہ پہلی بار رجسٹریشن ہے تو بعد میں مسجد کا خالی ریکارڈ بنایا جا سکتا ہے۔');
      }else{
        teacherAuthStatus('اس اکاؤنٹ کی Google تصدیق مکمل نہیں۔ مسجد رجسٹریشن روک دی گئی ہے۔');
      }
      return;
    }
    const profile=profileSnap.data();
    const hasGoogleProvider=user.emailVerified===true&&user.providerData?.some(provider=>provider.providerId==='google.com');
    const hasPhoneProvider=!!user.phoneNumber&&user.providerData?.some(provider=>provider.providerId==='phone');
    const isLinkedLegacyTeacher=hasGoogleProvider&&hasPhoneProvider&&profile.phoneNumber===user.phoneNumber;
    const isNewGoogleTeacher=hasGoogleProvider&&profile.authProvider==='google.com';
    const isLegacyPhoneTeacher=hasPhoneProvider&&profile.phoneNumber===user.phoneNumber;
    if(!isLinkedLegacyTeacher&&!isNewGoogleTeacher&&!isLegacyPhoneTeacher){
      teacherAuthStatus('اکاؤنٹ کی حفاظتی معلومات مطابقت نہیں رکھتیں۔ مدد حاصل کریں۔');return
    }
    const mosqueSnap=await firestore.collection('mosques').doc(profile.mosqueId).get();
    if(generation!==authSessionGeneration||window.atifFirebase?.auth?.currentUser?.uid!==user.uid)return;
    if(!mosqueSnap.exists){teacherAuthStatus('اس استاد کی مسجد دستیاب نہیں۔ منتظم سے رابطہ کریں۔');return}
    activeMosqueId=profile.mosqueId;
    showTransferMosqueId();
    startMosqueRecordSync(activeMosqueId);
    const data=mosqueSnap.data();
    db.mosque=data.name||'';
    db.mosquePhone=data.phone||user.phoneNumber||'';
    db.teacherName=data.teacherName||'';
    try{localStorage.setItem(KEY,JSON.stringify(db))}catch(error){console.warn('Local display cache was not updated:',error)}
    render();
    $('createMosquePanel').hidden=true;
    teacherAuthStatus('الحمدللہ! آپ کی مسجد مل گئی: '+(data.name||'نام درج نہیں')+'۔ لاگ اِن کامیاب ہے۔');
    updateTeacherAccount(user,'لاگ اِن کامیاب — '+(data.name||'مسجد'));
    setTeacherAppAccess(true);
  }catch(error){
    console.error('Teacher mosque lookup:',error);
    teacherAuthStatus(error.code==='permission-denied'?'اس اکاؤنٹ کو اس مسجد کے ریکارڈ تک فعال رسائی نہیں۔ سابق استاد کی رسائی ختم ہو سکتی ہے۔':'مسجد کا ریکارڈ حاصل نہیں ہو سکا۔ انٹرنیٹ اور Firebase Rules چیک کریں۔');
  }
}
$('createMosqueButton').onclick=async()=>{
  const generation=authSessionGeneration;
  const user=window.atifFirebase?.auth?.currentUser;
  const firestore=window.atifFirebase?.firestore;
  const name=$('newMosqueName').value.trim();
  const isGoogleTeacher=!!user&&user.emailVerified===true&&user.providerData?.some(provider=>provider.providerId==='google.com');
  if(!isGoogleTeacher){teacherAuthStatus('پہلے اپنے تصدیق شدہ Google اکاؤنٹ سے لاگ اِن کریں۔');return}
  if(!name){teacherAuthStatus('مسجد کا نام درج کریں۔');return}
  if(!firestore){teacherAuthStatus('Firestore دستیاب نہیں۔');return}
  $('createMosqueButton').disabled=true;
  try{
    const mosqueRef=firestore.collection('mosques').doc();
    const profileRef=firestore.collection('teacherProfiles').doc(user.uid);
    const capacityRef=mosqueRef.collection('meta').doc('activeChildren');
    const batch=firestore.batch();
    batch.set(mosqueRef,{
      name,
      phone:'',
      ownerUid:user.uid,
      activeTeacherUid:user.uid,
      pendingTeacherPhone:null,
      teacherName:'',
      createdAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    batch.set(profileRef,{
      mosqueId:mosqueRef.id,
      authProvider:'google.com',
      createdAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    batch.set(capacityRef,{
      activeCount:0,
      lastChildId:'',
      lastOperation:'init',
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    await batch.commit();
    if(generation!==authSessionGeneration||window.atifFirebase?.auth?.currentUser?.uid!==user.uid)return;
    activeMosqueId=mosqueRef.id;
    showTransferMosqueId();
    startMosqueRecordSync(activeMosqueId);
    db.mosque=name;
    db.mosquePhone='';
    db.teacherName='';
    try{localStorage.setItem(KEY,JSON.stringify(db))}catch(error){console.warn('Local display cache was not updated:',error)}
    render();
    $('createMosquePanel').hidden=true;
    teacherAuthStatus('مسجد رجسٹر ہو گئی۔ لاگ اِن کامیاب ہے؛ ایپ کھل رہی ہے۔');
    updateTeacherAccount(user,'لاگ اِن کامیاب — '+name);
    setTeacherAppAccess(true);
  }catch(error){
    console.error('Create mosque:',error);
    teacherAuthStatus(error.code==='permission-denied'?'Firebase Rules نے مسجد بنانے کی اجازت نہیں دی۔ Rules کی جانچ درکار ہے۔':'مسجد رجسٹر نہیں ہو سکی۔ دوبارہ کوشش سے پہلے نیٹ ورک اور Firebase چیک کریں۔');
  }finally{$('createMosqueButton').disabled=false}
};
function normalizeIndianPhone(value){
  let phone=String(value||'').replace(/[\s()-]/g,'');
  if(/^\d{10}$/.test(phone)) phone='+91'+phone;
  else if(/^91\d{10}$/.test(phone)) phone='+'+phone;
  return /^\+[1-9]\d{7,14}$/.test(phone)?phone:null;
}
let legacyTeacherConfirmation=null,legacyTeacherRecaptcha=null;
const legacyTeacherLinkStatus=(message)=>$('legacyTeacherLinkStatus').textContent=message;
$('legacyTeacherSendOtp').onclick=async()=>{
  const phone=normalizeIndianPhone($('legacyTeacherPhone').value);
  const auth=window.atifFirebase?.auth;
  if(!phone){legacyTeacherLinkStatus('پرانے استاد کا درست موبائل نمبر درج کریں۔');return}
  if(!auth){legacyTeacherLinkStatus('Firebase لاگ اِن دستیاب نہیں۔');return}
  $('legacyTeacherSendOtp').disabled=true;
  $('legacyTeacherLinkGoogle').hidden=true;
  try{
    if(legacyTeacherRecaptcha){try{legacyTeacherRecaptcha.clear()}catch{}legacyTeacherRecaptcha=null}
    legacyTeacherRecaptcha=new firebase.auth.RecaptchaVerifier('legacy-teacher-recaptcha',{size:'normal'});
    await legacyTeacherRecaptcha.render();
    legacyTeacherConfirmation=await auth.signInWithPhoneNumber(phone,legacyTeacherRecaptcha);
    $('legacyTeacherOtpWrap').hidden=false;$('legacyTeacherVerifyOtp').hidden=false;
    legacyTeacherLinkStatus('OTP بھیج دیا گیا ہے۔ اسی پرانے استاد کے رجسٹرڈ نمبر کا کوڈ درج کریں۔');
  }catch(error){
    console.error('Legacy teacher OTP:',error);
    legacyTeacherLinkStatus('OTP نہیں بھیجا جا سکا۔ Firebase: '+(error.code||error.message||'unknown'));
    if(legacyTeacherRecaptcha){try{legacyTeacherRecaptcha.clear()}catch{}legacyTeacherRecaptcha=null}
  }finally{$('legacyTeacherSendOtp').disabled=false}
};
$('legacyTeacherVerifyOtp').onclick=async()=>{
  const code=$('legacyTeacherOtpCode').value.trim();
  if(!legacyTeacherConfirmation){legacyTeacherLinkStatus('پہلے OTP حاصل کریں۔');return}
  if(!/^\d{6}$/.test(code)){legacyTeacherLinkStatus('6 ہندسوں کا OTP درج کریں۔');return}
  $('legacyTeacherVerifyOtp').disabled=true;
  try{
    const result=await legacyTeacherConfirmation.confirm(code);
    legacyTeacherConfirmation=null;
    const user=result.user;
    const phone=normalizeIndianPhone($('legacyTeacherPhone').value);
    if(!user?.phoneNumber||user.phoneNumber!==phone){
      legacyTeacherLinkStatus('تصدیق شدہ نمبر درج کردہ پرانے نمبر سے مختلف ہے۔ Google لنک نہیں کیا گیا۔');return
    }
    const profileSnap=await window.atifFirebase.firestore.collection('teacherProfiles').doc(user.uid).get();
    if(!profileSnap.exists||profileSnap.data().phoneNumber!==user.phoneNumber){
      legacyTeacherLinkStatus('اس نمبر سے پرانے استاد کی مسجد کا محفوظ پروفائل نہیں ملا۔ کوئی اکاؤنٹ تبدیل نہیں کیا گیا۔');return
    }
    $('legacyTeacherOtpWrap').hidden=true;$('legacyTeacherVerifyOtp').hidden=true;
    $('legacyTeacherOtpCode').value='';
    $('legacyTeacherLinkGoogle').hidden=false;
    legacyTeacherLinkStatus('پرانا استاد اکاؤنٹ تصدیق ہوگیا۔ اب Google اسی UID کے ساتھ منسلک کیا جا سکتا ہے۔');
  }catch(error){
    console.error('Legacy teacher OTP verification:',error);
    legacyTeacherLinkStatus((error.code==='auth/invalid-verification-code'?'OTP درست نہیں۔':'OTP کی تصدیق نہیں ہو سکی۔')+' ('+(error.code||'unknown')+')');
  }finally{$('legacyTeacherVerifyOtp').disabled=false}
};
$('legacyTeacherLinkGoogle').onclick=async()=>{
  const auth=window.atifFirebase?.auth;
  const user=auth?.currentUser;
  const hasPhone=!!user?.phoneNumber&&user.providerData?.some(provider=>provider.providerId==='phone');
  if(!hasPhone){legacyTeacherLinkStatus('پہلے پرانے استاد کے موبائل OTP سے تصدیق کریں۔');return}
  $('legacyTeacherLinkGoogle').disabled=true;
  try{
    const profileSnap=await window.atifFirebase.firestore.collection('teacherProfiles').doc(user.uid).get();
    if(!profileSnap.exists||profileSnap.data().phoneNumber!==user.phoneNumber){
      legacyTeacherLinkStatus('پرانے استاد کا پروفائل دوبارہ تصدیق نہیں ہوا۔ Google لنک روک دیا گیا۔');return
    }
    const provider=new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({prompt:'select_account'});
    await user.linkWithRedirect(provider);
  }catch(error){
    console.error('Link Google to legacy teacher:',error);
    const messages={
      'auth/credential-already-in-use':'یہ Google اکاؤنٹ کسی دوسرے Firebase UID سے منسلک ہے؛ خودکار ضم نہیں کیا جائے گا۔',
      'auth/provider-already-linked':'اس استاد اکاؤنٹ کے ساتھ Google پہلے ہی منسلک ہے۔',
      'auth/operation-not-allowed':'Firebase میں Google لاگ اِن فعال نہیں۔'
    };
    legacyTeacherLinkStatus((messages[error.code]||'Google منسلک نہیں ہو سکا۔')+' (Firebase: '+(error.code||error.message||'unknown')+')');
  }finally{$('legacyTeacherLinkGoogle').disabled=false}
};
$('mosqueLoginDemo').onclick=async()=>{
  const auth=window.atifFirebase?.auth;
  if(!auth){teacherAuthStatus('Firebase شروع نہیں ہوا۔ انٹرنیٹ اور صفحہ دوبارہ لوڈ ہونے کی جانچ کریں۔');return}
  const button=$('mosqueLoginDemo');button.disabled=true;
  teacherAuthStatus('Google محفوظ لاگ اِن کھولا جا رہا ہے…');
  try{
    const provider=new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({prompt:'select_account'});
    await auth.signInWithRedirect(provider);
  }catch(error){
    console.error('Teacher Google sign-in:',error);
    const messages={
      'auth/unauthorized-domain':'یہ ویب سائٹ Firebase کے Authorized domains میں شامل نہیں۔',
      'auth/operation-not-allowed':'Firebase میں Google لاگ اِن فراہم کنندہ فعال نہیں۔'
    };
    teacherAuthStatus((messages[error.code]||'Google لاگ اِن شروع نہیں ہو سکا۔')+' (Firebase: '+(error.code||error.message||'unknown')+')');
  }finally{button.disabled=false}
};
$('resumeTeacherSession').onclick=()=>{
  const user=window.atifFirebase?.auth?.currentUser;
  const hasGoogle=!!user?.emailVerified&&user.providerData?.some(provider=>provider.providerId==='google.com');
  const hasPhone=!!user?.phoneNumber&&user.providerData?.some(provider=>provider.providerId==='phone');
  if(!hasGoogle&&!hasPhone){teacherAuthStatus('استاد کا تصدیق شدہ موبائل یا Google اکاؤنٹ درکار ہے۔');return}
  stopMosqueRecordSync();activeMosqueId=null;resolveTeacherMosque(user);
};

$('signOutAccount').onclick=async()=>{
  const auth=window.atifFirebase?.auth;
  if(!auth?.currentUser){teacherAuthStatus('اس وقت کوئی اکاؤنٹ لاگ اِن نہیں۔');return}
  const button=$('signOutAccount');button.disabled=true;
  stopMosqueRecordSync();stopCamera();stopParentQrCamera();
  activeMosqueId=null;parentSessionActive=false;parentLinkedChildren=[];
  renderParentChildren();$('parentQrPanel').hidden=true;
  try{
    await auth.signOut();
    teacherAuthStatus('اکاؤنٹ سے محفوظ طریقے سے لاگ آؤٹ ہو گیا۔');
    parentStatus('لاگ آؤٹ ہو گیا۔ دوبارہ استعمال کے لیے OTP تصدیق کریں۔');
  }catch(error){
    console.error('Account sign out:',error);
    teacherAuthStatus('لاگ آؤٹ مکمل نہیں ہو سکا۔ انٹرنیٹ چیک کرکے دوبارہ کوشش کریں۔');
  }finally{button.disabled=false}
};

if(window.atifFirebase?.auth){
  window.atifFirebase.auth.onAuthStateChanged(user=>{
    authSessionGeneration++;
    stopMosqueRecordSync();
    activeMosqueId=null;
    setTeacherAppAccess(false);
    updateTeacherAccount(null,'');
    $('createMosquePanel').hidden=true;
    $('resumeTeacherSession').hidden=true;$('signOutAccount').hidden=true;
    parentSessionActive=false;parentLinkedChildren=[];stopParentQrCamera();renderParentChildren();$('parentQrPanel').hidden=true;$('activateParentSession').hidden=true;$('parentDashboardPage').hidden=true;
    if(user?.emailVerified&&user.providerData?.some(provider=>provider.providerId==='google.com')){
      // Keep the verified teacher inside the teacher flow while UID-to-mosque
      // mapping is resolved; never send a signed-in teacher back to the chooser.
      showEntryRoute('teacher');
      $('resumeTeacherSession').hidden=true;
      updateTeacherAccount(user,'مسجد کی اجازت کی تصدیق ہو رہی ہے…');
      teacherAuthStatus('Google لاگ اِن کامیاب۔ مسجد کی اجازت کی تصدیق ہو رہی ہے…');
      parentStatus('والدین اپنے موبائل نمبر سے الگ OTP تصدیق کریں۔');
      resolveTeacherMosque(user);
    }else if(user?.phoneNumber){
      $('resumeTeacherSession').hidden=false;$('activateParentSession').hidden=false;
      teacherAuthStatus('موبائل تصدیق موجود ہے۔ استاد کے لیے Google اکاؤنٹ لنک کرنا ضروری ہے۔');
      parentStatus('موبائل لاگ اِن موجود ہے۔ والدین کا محدود اکاؤنٹ فعال کرنے کے لیے بٹن دبائیں۔');
      setTeacherAppAccess(false);
    }else{
      teacherAuthStatus('ابھی لاگ اِن نہیں ہوا۔ Google کے بٹن سے استاد لاگ اِن کریں۔');
      parentStatus('سرپرست اپنا موبائل نمبر درج کرکے OTP حاصل کریں۔');
      setTeacherAppAccess(false);
      showEntryRoute('home');
    }
  });
}
// Resolve redirect results so Google sign-in/link errors are surfaced after the browser returns.
if(window.atifFirebase?.auth){
  window.atifFirebase.auth.getRedirectResult().then(result=>{
    if(!result?.user)return;
    const user=result.user;
    const linkedGoogle=user.providerData?.some(provider=>provider.providerId==='google.com');
    if(linkedGoogle){
      updateTeacherAccount(user,'Google لاگ اِن کامیاب — مسجد کی اجازت چیک ہو رہی ہے…');
      teacherAuthStatus('Google لاگ اِن کامیاب۔ مسجد کی اجازت کی تصدیق ہو رہی ہے…');
      // Explicitly complete teacher routing after redirect; do not leave the user on the entry chooser.
      if(window.atifFirebase?.auth?.currentUser?.uid===user.uid)resolveTeacherMosque(user);
    }
  }).catch(error=>{
    console.error('Firebase redirect result:',error);
    const messages={
      'auth/credential-already-in-use':'یہ Google اکاؤنٹ کسی دوسرے Firebase UID سے منسلک ہے؛ کوئی اکاؤنٹ ضم نہیں کیا گیا۔',
      'auth/provider-already-linked':'اس استاد اکاؤنٹ کے ساتھ Google پہلے ہی منسلک ہے۔',
      'auth/unauthorized-domain':'یہ ویب سائٹ Firebase کے Authorized domains میں شامل نہیں۔',
      'auth/operation-not-allowed':'Firebase میں Google لاگ اِن فعال نہیں۔'
    };
    const message=messages[error.code]||'Google لاگ اِن/لنک مکمل نہیں ہو سکا۔';
    teacherAuthStatus(message+' (Firebase: '+(error.code||'unknown')+')');
    legacyTeacherLinkStatus(message+' (Firebase: '+(error.code||'unknown')+')');
  });
}

let parentConfirmation=null,parentRecaptcha=null,parentSessionActive=false,parentLinkedChildren=[];
function parentStatus(message){$('parentAuthStatus').textContent=message;const dashboardStatus=$('parentDashboardStatus');if(dashboardStatus)dashboardStatus.textContent=message}
function isCurrentParentSession(phone){
  return parentSessionActive&&!!phone&&window.atifFirebase?.auth?.currentUser?.phoneNumber===phone;
}
function renderParentChildren(){
  const el=$('parentChildrenPreview');el.innerHTML='';
  const messageSelect=$('parentMessageChild');
  if(messageSelect){
    const previous=messageSelect.value;
    messageSelect.innerHTML='<option value="">بچہ منتخب کریں</option>'+parentLinkedChildren.map(item=>'<option value="'+esc(item.mosqueId+'|'+item.childId)+'">'+esc(item.name)+'</option>').join('');
    if(parentLinkedChildren.some(item=>item.mosqueId+'|'+item.childId===previous))messageSelect.value=previous;
  }
  if(!parentLinkedChildren.length){el.textContent='ابھی کوئی QR منسلک نہیں۔ ہر بچے کا مسجد والا QR درج کریں۔';return}
  parentLinkedChildren.forEach(item=>{
    const card=document.createElement('div');card.className='panel';
    const heading=document.createElement('strong');heading.textContent=item.name;card.append(heading);
    const meta=document.createElement('p');meta.className='muted';meta.textContent='مسجد: '+item.mosqueName+' • حاضری کے ریکارڈ: '+item.attendance.length;card.append(meta);
    const list=document.createElement('ul');
    item.attendance.slice().sort((x,y)=>(y.date||'').localeCompare(x.date||'')).slice(0,12).forEach(record=>{
      const li=document.createElement('li');li.textContent=(record.date||'')+' — '+(record.prayer||'')+' — '+(record.status||'');list.append(li)
    });
    if(!item.attendance.length){const li=document.createElement('li');li.textContent='ابھی حاضری کا ریکارڈ موجود نہیں۔';list.append(li)}
    card.append(list);el.append(card)
  })
}
$('parentLoginDemo').disabled=false;
$('parentLoginDemo').onclick=async()=>{
  const phone=normalizeIndianPhone($('parentLoginPhone').value);
  if(!phone){parentStatus('درست بھارتی موبائل نمبر درج کریں۔');return}
  const auth=window.atifFirebase?.auth;
  if(!auth){parentStatus('Firebase لاگ اِن دستیاب نہیں۔');return}
  $('parentLoginDemo').disabled=true;
  parentConfirmation=null;
  $('parentOtpWrap').hidden=true;$('verifyParentOtp').hidden=true;$('activateParentSession').hidden=true;
  $('parentOtpCode').value='';
  parentSessionActive=false;parentLinkedChildren=[];renderParentChildren();$('parentQrPanel').hidden=true;
  try{
    if(parentRecaptcha){try{parentRecaptcha.clear()}catch{}parentRecaptcha=null}
    parentRecaptcha=new firebase.auth.RecaptchaVerifier('parent-recaptcha-container',{size:'normal'});
    await parentRecaptcha.render();
    parentConfirmation=await auth.signInWithPhoneNumber(phone,parentRecaptcha);
    $('parentOtpWrap').hidden=false;$('verifyParentOtp').hidden=false;
    parentStatus('والدین کا OTP بھیج دیا گیا ہے۔ SMS کا 6 ہندسوں والا کوڈ درج کریں۔')
  }catch(error){
    console.error('Parent phone OTP:',error);
    const messages={'auth/invalid-phone-number':'موبائل نمبر درست نہیں۔','auth/too-many-requests':'بہت زیادہ کوششیں ہوئیں؛ کچھ دیر بعد دوبارہ کوشش کریں۔','auth/quota-exceeded':'آج کی SMS حد پوری ہو گئی ہے۔','auth/unauthorized-domain':'یہ ویب سائٹ Firebase میں مجاز نہیں۔'};
    parentStatus((messages[error.code]||'OTP نہیں بھیجا جا سکا۔ دوبارہ کوشش کریں۔')+' (Firebase: '+(error.code||error.message||'unknown')+')')
  }finally{$('parentLoginDemo').disabled=false}
};
$('verifyParentOtp').onclick=async()=>{
  const code=$('parentOtpCode').value.trim();
  if(!parentConfirmation){parentStatus('پہلے OTP حاصل کریں۔');return}
  if(!/^\d{6}$/.test(code)){parentStatus('6 ہندسوں کا OTP درج کریں۔');return}
  $('verifyParentOtp').disabled=true;
  try{
    const result=await parentConfirmation.confirm(code);
    parentConfirmation=null;$('parentOtpWrap').hidden=true;$('verifyParentOtp').hidden=true;$('parentOtpCode').value='';
    $('activateParentSession').hidden=false;
    parentStatus('موبائل نمبر کی تصدیق کامیاب۔ اب والدین کا محدود اکاؤنٹ فعال کریں۔')
  }catch(error){console.error('Parent OTP verification:',error);parentStatus(error.code==='auth/invalid-verification-code'?'OTP درست نہیں۔':'OTP کی تصدیق نہیں ہو سکی۔')}
  finally{$('verifyParentOtp').disabled=false}
};
function parentLinksStorageKey(phone){return 'atif_parent_links_v1:'+phone}
function saveParentLinkIds(phone){
  try{localStorage.setItem(parentLinksStorageKey(phone),JSON.stringify(parentLinkedChildren.map(x=>({mosqueId:x.mosqueId,childId:x.childId}))))}
  catch(error){console.warn('Parent QR links could not be saved locally:',error)}
}
async function restoreParentLinks(phone){
  const isCurrentSession=()=>parentSessionActive&&window.atifFirebase?.auth?.currentUser?.phoneNumber===phone;
  if(!isCurrentSession())return;
  let ids=[];
  try{ids=JSON.parse(localStorage.getItem(parentLinksStorageKey(phone))||'[]')}catch(error){console.warn('Saved parent QR links could not be read:',error)}
  if(!Array.isArray(ids))ids=[];
  parentLinkedChildren=[];
  const retainedIds=[];
  const firestore=window.atifFirebase?.firestore;
  for(const link of ids){
    if(!isCurrentSession())return;
    if(!link||typeof link.mosqueId!=='string'||typeof link.childId!=='string')continue;
    try{
      const mosqueRef=firestore.collection('mosques').doc(link.mosqueId);
      const childSnap=await mosqueRef.collection('children').doc(link.childId).get();
      if(!isCurrentSession())return;
      if(!childSnap.exists)continue;
      const child=childSnap.data();
      if(!Array.isArray(child.guardianPhones)||!child.guardianPhones.includes(phone))continue;
      const attendanceSnap=await mosqueRef.collection('attendance').where('childId','==',link.childId).get();
      if(!isCurrentSession())return;
      const attendance=attendanceSnap.docs.map(doc=>{const x=doc.data();return{date:x.date||'',prayer:x.prayer||'',status:x.status||''}});
      parentLinkedChildren.push({mosqueId:link.mosqueId,childId:link.childId,name:child.name||'طالب علم',mosqueName:'مسجد شناخت: '+link.mosqueId.slice(0,8),attendance});
      retainedIds.push({mosqueId:link.mosqueId,childId:link.childId});
    }catch(error){
      if(!isCurrentSession())return;
      console.warn('A saved parent QR link could not be restored:',error);
      // Keep links that could not be checked due to a temporary network or service error.
      retainedIds.push({mosqueId:link.mosqueId,childId:link.childId});
    }
  }
  if(!isCurrentSession())return;
  try{localStorage.setItem(parentLinksStorageKey(phone),JSON.stringify(retainedIds))}
  catch(error){console.warn('Parent QR links could not be updated locally:',error)}
}
$('activateParentSession').onclick=async()=>{
  const user=window.atifFirebase?.auth?.currentUser;
  if(!user?.phoneNumber){parentStatus('پہلے اپنے نمبر پر OTP کی تصدیق کریں۔');return}
  if(normalizeIndianPhone($('parentLoginPhone').value)!==user.phoneNumber){parentStatus('لاگ اِن نمبر درج کردہ سرپرست نمبر سے مختلف ہے۔ دوبارہ OTP کریں۔');return}
  stopMosqueRecordSync();activeMosqueId=null;parentSessionActive=true;parentLinkedChildren=[];
  $('parentQrPanel').hidden=false;renderParentChildren();
  $('parentLoginGate').hidden=true;$('entryChoice').hidden=true;$('parentDashboardPage').hidden=false;
  parentStatus('والدین کا محدود سیشن فعال ہے۔ محفوظ شدہ QR روابط کی دوبارہ تصدیق ہو رہی ہے۔');
  await restoreParentLinks(user.phoneNumber);
  if(!isCurrentParentSession(user.phoneNumber))return;
  renderParentChildren();
  parentStatus('والدین کا محدود سیشن فعال ہے۔ محفوظ شدہ بچے دوبارہ لوڈ ہوگئے؛ مزید بچوں کے QR بھی شامل کر سکتے ہیں۔')
};
$('addParentQr').onclick=async()=>{
  if(!parentSessionActive){parentStatus('پہلے والدین کا OTP تصدیق کرکے محدود سیشن فعال کریں۔');return}
  const raw=$('parentQrToken').value.trim(),parts=raw.split(':');
  if(parts.length!==3||parts[0]!=='ATIF-CHILD'||!parts[1]||!parts[2]){parentStatus('درست مسجد والا بچے کا QR کوڈ درج کریں۔');return}
  if(parentLinkedChildren.some(x=>x.mosqueId===parts[1]&&x.childId===parts[2])){parentStatus('یہ بچہ پہلے ہی شامل ہے۔');return}
  const sessionPhone=window.atifFirebase.auth.currentUser?.phoneNumber;
  if(!isCurrentParentSession(sessionPhone)){parentStatus('والدین کا سیشن ختم ہو چکا ہے؛ دوبارہ OTP تصدیق کریں۔');return}
  $('addParentQr').disabled=true;
  try{
    const firestore=window.atifFirebase.firestore;
    const mosqueRef=firestore.collection('mosques').doc(parts[1]);
    const childRef=mosqueRef.collection('children').doc(parts[2]);
    const childSnap=await childRef.get();
    if(!isCurrentParentSession(sessionPhone))return;
    if(!childSnap.exists)throw new Error('QR_NOT_FOUND');
    const child=childSnap.data();
    if(!Array.isArray(child.guardianPhones)||!child.guardianPhones.includes(sessionPhone))throw new Error('NOT_LINKED');
    // Parents cannot read the mosque document; show a short opaque mosque ID instead.
    const mosqueName='مسجد شناخت: '+parts[1].slice(0,8);
    const attendanceSnap=await mosqueRef.collection('attendance').where('childId','==',parts[2]).get();
    if(!isCurrentParentSession(sessionPhone))return;
    const attendance=attendanceSnap.docs.map(doc=>{const x=doc.data();return{date:x.date||'',prayer:x.prayer||'',status:x.status||''}});
    parentLinkedChildren.push({mosqueId:parts[1],childId:parts[2],name:child.name||'طالب علم',mosqueName,attendance});
    saveParentLinkIds(sessionPhone);
    $('parentQrToken').value='';renderParentChildren();
    parentStatus('بچہ محفوظ طریقے سے منسلک ہوگیا۔ اسی نمبر کے دوسرے بچوں کے QR بھی شامل کر سکتے ہیں۔')
  }catch(error){
    console.error('Parent QR link:',error);
    parentStatus(error.message==='NOT_LINKED'?'اس QR کے بچے کے ریکارڈ میں یہ موبائل نمبر سرپرست کے طور پر درج نہیں۔':error.message==='QR_NOT_FOUND'?'یہ QR ریکارڈ نہیں ملا۔':'ریکارڈ نہیں کھل سکا۔ انٹرنیٹ یا Firebase Rules چیک کریں۔')
  }finally{$('addParentQr').disabled=false}
};
$('sendParentMessage').onclick=async()=>{
  if(!parentSessionActive){$('parentMessageStatus').textContent='پہلے والدین کا محدود اکاؤنٹ فعال کریں۔';return}
  const sessionPhone=window.atifFirebase.auth.currentUser?.phoneNumber;
  if(!isCurrentParentSession(sessionPhone)){$('parentMessageStatus').textContent='والدین کا سیشن ختم ہو چکا ہے؛ دوبارہ OTP تصدیق کریں۔';return}
  const selected=$('parentMessageChild').value,parts=selected.split('|');
  const item=parentLinkedChildren.find(x=>x.mosqueId===parts[0]&&x.childId===parts[1]);
  const text=$('parentMessageText').value.trim(),type=$('parentMessageType').value;
  if((type.includes('گھر میں نماز')||type.includes('دوسری مسجد میں نماز'))&&!isValidAttendanceDate($('parentMessageDate').value)){$('parentMessageStatus').textContent='نماز کی درست تاریخ منتخب کریں۔';return}
  if(!item){$('parentMessageStatus').textContent='بچہ منتخب کریں اور پہلے اس کا QR منسلک کریں۔';return}
  if(!text){$('parentMessageStatus').textContent='مختصر اطلاع لکھیں۔';return}
  if(text.length>500){$('parentMessageStatus').textContent='پیغام 500 حروف سے کم رکھیں۔';return}
  const button=$('sendParentMessage');button.disabled=true;
  try{
    const base=window.atifFirebase.firestore.collection('mosques').doc(item.mosqueId);
    await base.collection('messages').add({
      childId:item.childId,type,text,date:new Date().toLocaleString('ur-PK'),
      attendanceDate:$('parentMessageDate').value,prayer:$('parentMessagePrayer').value,
      phoneNumber:sessionPhone,
      status:'pending',createdAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    if(!isCurrentParentSession(sessionPhone))return;
    $('parentMessageText').value='';
    $('parentMessageStatus').textContent='اطلاع استاد کو بھیج دی گئی ہے۔ حاضری تبدیل نہیں ہوئی؛ استاد اس کی تصدیق کریں گے۔';
  }catch(error){
    console.error('Parent message:',error);
    $('parentMessageStatus').textContent='اطلاع نہیں بھیجی جا سکی۔ انٹرنیٹ یا Firebase Rules چیک کریں۔';
  }finally{button.disabled=false}
};
// والدین کے لیے الگ QR کیمرہ؛ یہ صرف QR پڑھتا ہے، حاضری میں کوئی تبدیلی نہیں کرتا۔
let parentCameraStream=null,parentScanTimer=null,parentDetector=null,parentLastScan='',parentCameraGeneration=0;
function stopParentQrCamera(){
  parentCameraGeneration++;
  if(parentScanTimer)clearInterval(parentScanTimer);parentScanTimer=null;
  if(parentCameraStream)parentCameraStream.getTracks().forEach(track=>track.stop());
  parentCameraStream=null;$('parentCameraPreview').srcObject=null;
  $('startParentQrScan').disabled=false;$('stopParentQrScan').disabled=true;
}
$('startParentQrScan').onclick=async()=>{
  if(!parentSessionActive){parentStatus('پہلے والدین کا OTP تصدیق کرکے محدود اکاؤنٹ فعال کریں۔');return}
  if(!('BarcodeDetector'in window)){ $('parentQrScanStatus').textContent='اس براؤزر میں QR کیمرہ دستیاب نہیں؛ نیچے کوڈ درج کرنے کا طریقہ استعمال کریں۔';return}
  const generation=++parentCameraGeneration;$('startParentQrScan').disabled=true;
  try{
    parentDetector=new BarcodeDetector({formats:['qr_code']});
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(generation!==parentCameraGeneration||!parentSessionActive){stream.getTracks().forEach(track=>track.stop());return}
    parentCameraStream=stream;
    $('parentCameraPreview').srcObject=stream;await $('parentCameraPreview').play();
    if(generation!==parentCameraGeneration||!parentSessionActive){stream.getTracks().forEach(track=>track.stop());return}
    $('stopParentQrScan').disabled=false;
    $('parentQrScanStatus').textContent='بچے کا QR کیمرے کے سامنے لائیں۔';
    parentScanTimer=setInterval(async()=>{
      if(generation!==parentCameraGeneration||!parentSessionActive)return;
      try{
        const codes=await parentDetector.detect($('parentCameraPreview'));
        if(generation!==parentCameraGeneration||!parentSessionActive||!codes.length)return;
        const raw=codes[0].rawValue||'';
        if(!raw.startsWith('ATIF-CHILD:')||raw===parentLastScan)return;
        parentLastScan=raw;$('parentQrToken').value=raw;
        stopParentQrCamera();$('parentQrScanStatus').textContent='QR پڑھ لیا گیا؛ اب محفوظ تصدیق جاری ہے۔';
        $('addParentQr').click();setTimeout(()=>{parentLastScan=''},1500);
      }catch{}
    },450);
  }catch(error){
    if(generation!==parentCameraGeneration)return;
    console.error('Parent QR camera:',error);
    $('parentQrScanStatus').textContent='کیمرہ نہیں کھل سکا۔ اجازت دیں اور HTTPS ویب سائٹ استعمال کریں۔ دستی کوڈ درج کرنے کا طریقہ بھی موجود ہے۔';
    stopParentQrCamera();
  }
};
$('stopParentQrScan').onclick=stopParentQrCamera;
$('sendDemoMessage').onclick=async()=>{const studentId=$('messageStudent').value,text=$('messageText').value.trim();if(!studentId||!text){alert('طالب علم اور پیغام دونوں درج کریں۔');return}const type=$('messageType').value,date=new Date().toLocaleString('ur-PK'),createdAt=Date.now();if(activeMosqueId){if(!cloudReady){alert('آن لائن ریکارڈ ابھی لوڈ ہو رہا ہے۔');return}try{await window.atifFirebase.firestore.collection('mosques').doc(activeMosqueId).collection('messages').add({childId:studentId,type,text,date,createdAt,status:'teacher-note',createdAtServer:firebase.firestore.FieldValue.serverTimestamp()})}catch(error){console.error('Save message:',error);alert('پیغام Firebase میں محفوظ نہیں ہو سکا۔');return}}else{db.messages=db.messages||[];db.messages.push({studentId,type,text,date,createdAt});save()}$('messageText').value='';renderMessages();alert(activeMosqueId?'پیغام Firebase میں محفوظ ہو گیا۔':'پیغام صرف اسی موبائل میں محفوظ ہوا؛ آن لائن کے لیے استاد لاگ اِن کریں۔')};
function renderFeedback(){const el=$('feedbackList');if(!el)return;el.innerHTML='';(db.feedback||[]).slice().reverse().forEach(item=>{const d=document.createElement('div');d.className='message-item';d.innerHTML=`<strong>${esc(item.type)}</strong><p>${esc(item.text)}</p><small>${esc(item.date)}</small>`;el.append(d)});if(!el.children.length)el.innerHTML='<div class="panel muted">ابھی کوئی رائے محفوظ نہیں۔</div>'}
$('feedbackForm').addEventListener('submit',e=>{e.preventDefault();const text=$('feedbackText').value.trim();if(!text)return;db.feedback=db.feedback||[];db.feedback.push({type:$('feedbackType').value,text,date:new Date().toLocaleString('ur-PK')});$('feedbackText').value='';save();renderFeedback();alert('آپ کی رائے اس موبائل میں محفوظ ہوگئی۔ آن لائن بھیجنے کی سہولت Firebase کے بعد فعال ہوگی۔')});
$('exportData').onclick=()=>{const blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='atif-namaz-demo-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
$('clearData').onclick=()=>{if(confirm('کیا آپ اس موبائل کے نمونے کا تمام مقامی ڈیٹا حذف کرنا چاہتے ہیں؟')){localStorage.removeItem(KEY);db={mosque:'',mosquePhone:'',teacherName:'',teacherPhoto:'',students:[],attendance:{},messages:[],feedback:[]};render()}};
window.addEventListener('pagehide',()=>{stopCamera();stopParentQrCamera()});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
render();
