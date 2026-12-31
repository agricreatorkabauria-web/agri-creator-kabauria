/* AGRI CREATOR KABAURIA — admin-only browser panel */
(() => {
"use strict";
const URL="https://glqvogbslefynoyamqxt.supabase.co";
const KEY="sb_publishable_1_SvRDHwIAsM72oHEQC6nA_zo9FlX0d";
const db=window.supabase.createClient(URL,KEY,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const state={user:null,creators:[],applications:[],videos:[],products:[],sales:[],commissions:[],publications:[]};
let adminNotificationChannel=null;
const pages={overview:"Ringkasan operasional",applications:"Pendaftaran Creator",creators:"Manajemen creator",videos:"Antrean video",products:"Manajemen produk",sales:"Penjualan & komisi",publications:"Riwayat publikasi"};
const money=n=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n||0));
const date=s=>s?new Date(s).toLocaleDateString("id-ID"):"—";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const msg=(id,text,error=false)=>{const el=$(id);if(el){el.textContent=text;el.style.color=error?"#a83232":"#68756d";}};
const options=(items,value,label,empty)=>'<option value="">'+esc(empty||"Pilih")+'</option>'+items.map(x=>'<option value="'+esc(x[value])+'">'+esc(label(x))+'</option>').join("");
function rowEmpty(id,cols,text="Belum ada data."){$(id).innerHTML='<tr><td colspan="'+cols+'" class="empty">'+esc(text)+'</td></tr>';}
function pill(status){const c=["active","sudah_tayang","published","verified","approved","paid"].includes(status)?"good":["pending","menunggu_pemeriksaan","proses_editing","scheduled","draft","perlu_revisi"].includes(status)?"warn":["rejected","ditolak","suspended","failed","cancelled"].includes(status)?"bad":"";return '<span class="pill '+c+'">'+esc(status||"—")+'</span>';}
function setPage(name){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===name));document.querySelectorAll(".nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===name));$("pageTitle").textContent=pages[name]||"Admin";window.scrollTo({top:0,behavior:"smooth"});}
function guard(){if(!state.user){$("adminShell").classList.add("hidden");$("authGate").classList.remove("hidden");return false;}if(state.user.app_metadata?.role!=="admin"){$("adminShell").classList.add("hidden");$("authGate").classList.remove("hidden");msg("authMsg","Akun ini belum memiliki role admin. Minta pemilik proyek menetapkan app_metadata.role = admin.",true);return false;}$("authGate").classList.add("hidden");$("adminShell").classList.remove("hidden");$("adminEmail").textContent=state.user.email||"Admin";return true;}
async function loadAll(){
 const [c,a,v,p,s,k,pu]=await Promise.all([
 db.from("creators").select("id,user_id,creator_code,display_name,contact_phone,status,created_at").order("created_at",{ascending:false}),
 db.from("creator_applications").select("id,full_name,phone,status,creator_id,admin_notes,first_video_filename,first_video_mime_type,first_video_size,terms_accepted,terms_version,terms_accepted_at,created_at,reviewed_at").order("created_at",{ascending:false}),
 db.from("videos").select("id,creator_id,title,description,original_filename,mime_type,file_size,storage_provider,storage_url,status,admin_notes,created_at").order("created_at",{ascending:false}),
 db.from("products").select("id,name,category,platform,affiliate_url,commission_basis,is_active,created_at").order("created_at",{ascending:false}),
 db.from("affiliate_sales").select("id,publication_id,creator_id,video_id,product_id,platform,external_order_ref,sale_amount,verified,sold_at,created_at").order("created_at",{ascending:false}),
 db.from("commissions").select("id,sale_id,creator_id,amount,status,created_at").order("created_at",{ascending:false}),
 db.from("publications").select("id,video_id,platform,tracking_code,post_url,published_at,status,created_at").order("created_at",{ascending:false})
 ]);
 for(const [r,n] of [[c,"creator"],[a,"permohonan creator"],[v,"video"],[p,"produk"],[s,"penjualan"],[k,"komisi"],[pu,"publikasi"]])if(r.error)throw new Error("Gagal memuat "+n+": "+r.error.message);
 state.creators=c.data||[];state.applications=a.data||[];state.videos=v.data||[];state.products=p.data||[];state.sales=s.data||[];state.commissions=k.data||[];state.publications=pu.data||[];
 renderAll();
}
function formatFileSize(bytes){
 const n=Number(bytes||0);
 if(!n)return "Ukuran tidak diketahui";
 if(n<1024*1024)return (n/1024).toFixed(1)+" KB";
 return (n/(1024*1024)).toFixed(2)+" MB";
}
function creatorName(id){return state.creators.find(x=>x.id===id)?.display_name||"Creator tidak ditemukan";}
function creatorCode(id){return state.creators.find(x=>x.id===id)?.creator_code||"—";}
function videoTitle(id){return state.videos.find(x=>x.id===id)?.title||"—";}
function productName(id){return state.products.find(x=>x.id===id)?.name||"—";}
function renderAll(){renderOverview();renderApplications();renderCreators();renderVideos();renderProducts();renderSales();renderCommissions();renderPublications();fillSelects();}
function renderOverview(){
 $("mCreators").textContent=state.creators.length;
 $("mVideos").textContent=state.videos.filter(x=>x.status==="menunggu_pemeriksaan").length;
 $("mSales").textContent=state.sales.filter(x=>x.verified).length;
 $("mCommission").textContent=money(state.commissions.filter(x=>["approved","paid"].includes(x.status)).reduce((a,x)=>a+Number(x.amount||0),0));
 const pending=state.applications.filter(x=>x.status==="pending").length;
 $("applicationBadge").textContent=pending;
 $("applicationBadge").classList.toggle("hidden",pending===0);
 $("applicationSummary").textContent=pending
   ? pending+" pendaftaran creator menunggu konfirmasi admin."
   : "Tidak ada pendaftaran baru yang menunggu konfirmasi.";
 const rv=$("recentVideos");rv.innerHTML="";
 state.videos.slice(0,6).forEach(v=>{const tr=document.createElement("tr");tr.innerHTML='<td>'+esc(v.title)+'</td><td>'+esc(creatorName(v.creator_id))+'</td><td>'+pill(v.status)+'</td>';rv.appendChild(tr);});
 if(!rv.children.length)rowEmpty("recentVideos",3);
 const rc=$("recentCreators");rc.innerHTML="";
 state.creators.slice(0,6).forEach(c=>{const tr=document.createElement("tr");tr.innerHTML='<td>'+esc(c.display_name)+'</td><td>'+esc(c.contact_phone||"—")+'</td><td>'+pill(c.status)+'</td>';rc.appendChild(tr);});
 if(!rc.children.length)rowEmpty("recentCreators",3);
}
function renderApplications(){
 const body=$("applicationRows");body.innerHTML="";
 state.applications.forEach(a=>{
   const code=a.creator_id?creatorCode(a.creator_id):"—";
   let action="—";
   if(a.status==="pending") action='<button class="btn" data-app-approve="'+a.id+'">Setujui</button> <button class="btn danger" data-app-reject="'+a.id+'">Tolak</button>';
   const videoMeta = a.first_video_filename
     ? '<b>'+esc(a.first_video_filename)+'</b><br><small class="muted">'+esc(a.first_video_mime_type||"video")+' • '+formatFileSize(a.first_video_size)+'</small><br>'+pill("file_belum_tersimpan")
     : '<span class="pill bad">Video tidak tercatat</span>';
   const terms = a.terms_accepted
     ? '<span class="pill good">Disetujui</span><br><small class="muted">'+date(a.terms_accepted_at||a.created_at)+'</small>'
     : '<span class="pill bad">Belum setuju</span>';
   const tr=document.createElement("tr");
   tr.innerHTML='<td><b>'+esc(a.full_name)+'</b></td><td>'+esc(a.phone)+'</td><td>'+videoMeta+'</td><td>'+terms+'</td><td>'+date(a.created_at)+'</td><td>'+pill(a.status)+'</td><td><b>'+esc(code)+'</b></td><td>'+action+'</td>';
   body.appendChild(tr);
 });
 if(!body.children.length)rowEmpty("applicationRows",8,"Belum ada pendaftaran creator.");
}
function renderCreators(){
 const term=($("creatorSearch").value||"").toLowerCase(),body=$("creatorRows");body.innerHTML="";
 state.creators.filter(c=>(c.creator_code+" "+c.display_name+" "+(c.contact_phone||"")).toLowerCase().includes(term)).forEach(c=>{
 const tr=document.createElement("tr");
 tr.innerHTML='<td><b>'+esc(c.creator_code||"—")+'</b> <button class="btn light" style="padding:5px 7px" data-copy-creator="'+c.id+'" '+(c.creator_code?'':'disabled')+'>Salin ID</button></td><td>'+esc(c.display_name)+'</td><td>'+esc(c.contact_phone||"—")+'</td><td>'+pill(c.status)+'</td><td>'+date(c.created_at)+'</td><td><select data-status="'+c.id+'"><option value="pending">pending</option><option value="active">active</option><option value="rejected">rejected</option><option value="suspended">suspended</option></select> <button class="btn light" data-save-creator="'+c.id+'">Simpan</button></td>';
 tr.querySelector("select").value=c.status;body.appendChild(tr);
 });
 if(!body.children.length)rowEmpty("creatorRows",6);
}
function renderVideos(){
 const term=($("videoSearch").value||"").toLowerCase(),body=$("videoRows");body.innerHTML="";
 const sts=["menunggu_pemeriksaan","diterima","perlu_revisi","proses_editing","siap_tayang","sudah_tayang","ditolak"];
 state.videos.filter(v=>(v.title+" "+(v.original_filename||"")+" "+creatorName(v.creator_id)).toLowerCase().includes(term)).forEach(v=>{
 const tr=document.createElement("tr"),sel=sts.map(s=>'<option value="'+s+'">'+s+'</option>').join("");
 const link=v.storage_url?'<a class="back" target="_blank" rel="noopener noreferrer" href="'+esc(v.storage_url)+'">Buka video</a>':'<span class="pill warn">Belum tersimpan</span>';
 const fileInfo=v.original_filename?'<b>'+esc(v.original_filename)+'</b><br><small class="muted">'+esc(v.mime_type||"video")+' • '+formatFileSize(v.file_size)+'</small>':esc(productFromDescription(v.description));
 tr.innerHTML='<td><b>'+esc(v.title)+'</b><br><small class="muted">'+fileInfo+'</small></td><td>'+esc(creatorName(v.creator_id))+'</td><td>'+link+'</td><td><select data-vstatus="'+v.id+'">'+sel+'</select></td><td><input data-vnote="'+v.id+'" value="'+esc(v.admin_notes||"")+'" placeholder="Catatan admin"></td><td><button class="btn light" data-save-video="'+v.id+'">Simpan</button></td>';
 tr.querySelector("select").value=v.status;body.appendChild(tr);
 });
 if(!body.children.length)rowEmpty("videoRows",6);
}
function productFromDescription(d){const m=(d||"").match(/Produk:\s*([^\n]+)/);return m?m[1]:"";}
function renderProducts(){const body=$("productRows");body.innerHTML="";state.products.forEach(p=>{const tr=document.createElement("tr");tr.innerHTML='<td><b>'+esc(p.name)+'</b><br><small class="muted">'+esc(p.category||"")+'</small></td><td>'+esc(p.platform)+'</td><td>'+pill(p.is_active?"active":"nonaktif")+'</td><td><button class="btn light" data-toggle-product="'+p.id+'">'+(p.is_active?"Nonaktifkan":"Aktifkan")+'</button></td>';body.appendChild(tr);});if(!body.children.length)rowEmpty("productRows",4);}
function renderSales(){const body=$("saleRows");body.innerHTML="";state.sales.forEach(s=>{const pub=state.publications.find(p=>p.id===s.publication_id);const tr=document.createElement("tr");tr.innerHTML='<td>'+esc(s.external_order_ref||"—")+'</td><td>'+esc(pub?.tracking_code||"Manual / tanpa kode")+'</td><td>'+esc(creatorName(s.creator_id))+'</td><td>'+esc(s.platform)+'</td><td>'+money(s.sale_amount)+'</td><td>'+pill(s.verified?"verified":"pending")+'</td><td>'+date(s.sold_at||s.created_at)+'</td>';body.appendChild(tr);});if(!body.children.length)rowEmpty("saleRows",7);}
function renderCommissions(){const body=$("commissionRows");body.innerHTML="";const sts=["pending","approved","paid","cancelled"];state.commissions.forEach(c=>{const tr=document.createElement("tr");tr.innerHTML='<td>'+esc(creatorName(c.creator_id))+'</td><td>'+money(c.amount)+'</td><td>'+pill(c.status)+'</td><td>'+date(c.created_at)+'</td><td><select data-cstatus="'+c.id+'">'+sts.map(s=>'<option value="'+s+'">'+s+'</option>').join("")+'</select> <button class="btn light" data-save-commission="'+c.id+'">Simpan</button></td>';tr.querySelector("select").value=c.status;body.appendChild(tr);});if(!body.children.length)rowEmpty("commissionRows",5);}
function renderPublications(){const body=$("publicationRows");body.innerHTML="";state.publications.forEach(p=>{const v=state.videos.find(x=>x.id===p.video_id);const tr=document.createElement("tr"),link=p.post_url?'<a class="back" href="'+esc(p.post_url)+'" target="_blank" rel="noopener noreferrer">Buka</a>':"—";const code='<b>'+esc(p.tracking_code||"—")+'</b> <button class="btn light" style="padding:5px 7px" data-copy-tracking="'+esc(p.id)+'">Salin</button>';tr.innerHTML='<td>'+code+'</td><td>'+esc(videoTitle(p.video_id))+'</td><td>'+esc(v?creatorName(v.creator_id):"—")+'</td><td>'+esc(p.platform)+'</td><td>'+pill(p.status)+'</td><td>'+date(p.published_at||p.created_at)+'</td><td>'+link+'</td>';body.appendChild(tr);});if(!body.children.length)rowEmpty("publicationRows",7);}
function fillSelects(){
 $("saleCreator").innerHTML=options(state.creators,"id",c=>c.display_name+" — "+(c.contact_phone||"tanpa kontak"),"Pilih creator");
 $("saleProduct").innerHTML=options(state.products.filter(p=>p.is_active),"id",p=>p.name,"Pilih produk");
 $("pubVideo").innerHTML=options(state.videos,"id",v=>v.title+" — "+creatorName(v.creator_id),"Pilih video");
 $("salePublication").innerHTML=options(state.publications.filter(p=>p.status==="published"),"id",p=>{const v=state.videos.find(x=>x.id===p.video_id);return (p.tracking_code||"Tanpa kode")+" — "+(v?.title||"Video")+" / "+(v?creatorName(v.creator_id):"Creator");},"Pilih kode publikasi");
 updateVideoChoices();
 updateSaleAttribution();
}
function updateVideoChoices(){const id=$("saleCreator").value;const items=state.videos.filter(v=>!id||v.creator_id===id);$("saleVideo").innerHTML='<option value="">Tidak diketahui / tidak ada atribusi video</option>'+items.map(v=>'<option value="'+esc(v.id)+'">'+esc(v.title)+'</option>').join("");}
function updateSaleAttribution(){
 const publicationId=$("salePublication").value;
 const publication=state.publications.find(p=>p.id===publicationId);
 if(publication){
  const video=state.videos.find(v=>v.id===publication.video_id);
  if(video){
   $("saleCreator").value=video.creator_id;
   $("saleCreator").disabled=true;
   updateVideoChoices();
   $("saleVideo").value=video.id;
   $("saleVideo").disabled=true;
   msg("saleAttributionMsg","Kode "+publication.tracking_code+" mengunci creator dan video sesuai publikasi: "+creatorName(video.creator_id)+" — "+video.title+".");
   return;
  }
 }
 $("saleCreator").disabled=false;
 $("saleVideo").disabled=false;
 updateVideoChoices();
 msg("saleAttributionMsg","Tanpa kode publikasi, creator/video dipilih manual dan harus cocok dengan laporan transaksi.");
}
function startApplicationNotifications(){
 if(adminNotificationChannel)return;
 adminNotificationChannel=db.channel("admin-creator-application-notifications")
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"creator_applications"},payload=>{
    const name=payload.new?.full_name||"Creator baru";
    $("applicationLiveText").textContent="Pendaftaran creator baru dari "+name+".";
    $("applicationLiveToast").classList.remove("hidden");
    loadAll().catch(err=>console.error("Gagal memperbarui permohonan creator:",err));
  })
  .subscribe(status=>{if(status==="CHANNEL_ERROR")console.error("Notifikasi realtime creator gagal tersambung.");});
}
async function edgeErrorMessage(error){
 try{
  if(error?.context&&typeof error.context.clone==="function"){
   const body=await error.context.clone().json();
   if(body?.error)return body.error;
  }
 }catch{}
 return error?.message||"Permintaan tidak dapat diproses.";
}
async function handleError(id,error){console.error(error);msg(id,error.message||String(error),true);}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();const b=e.currentTarget.querySelector("button");b.disabled=true;b.textContent="Memeriksa akun...";try{const d=Object.fromEntries(new FormData(e.currentTarget));const {data,error}=await db.auth.signInWithPassword({email:d.email,password:d.password});if(error)throw error;state.user=data.user;if(!guard()){await db.auth.signOut();state.user=null;return;}startApplicationNotifications();await loadAll();setPage("overview");}catch(err){msg("authMsg",err.message,true);}finally{b.disabled=false;b.textContent="Masuk ke panel admin";}});
$("logoutBtn").addEventListener("click",async()=>{if(adminNotificationChannel){await db.removeChannel(adminNotificationChannel);adminNotificationChannel=null;}await db.auth.signOut();state.user=null;state.creators=[];state.applications=[];state.videos=[];state.products=[];state.sales=[];state.commissions=[];state.publications=[];$("adminShell").classList.add("hidden");$("authGate").classList.remove("hidden");$("loginForm").reset();msg("authMsg","Anda sudah keluar.");});
document.querySelectorAll(".nav button").forEach(b=>b.addEventListener("click",()=>setPage(b.dataset.page)));
$("goApplications").addEventListener("click",()=>setPage("applications"));
$("openNewApplications").addEventListener("click",()=>{$("applicationLiveToast").classList.add("hidden");setPage("applications");});
$("refreshApplications").addEventListener("click",async()=>{const b=$("refreshApplications");b.disabled=true;try{await loadAll();msg("applicationMsg","Daftar permohonan diperbarui.");}catch(err){await handleError("applicationMsg",err);}finally{b.disabled=false;}});
$("creatorSearch").addEventListener("input",renderCreators);$("videoSearch").addEventListener("input",renderVideos);$("saleCreator").addEventListener("change",updateVideoChoices);$("salePublication").addEventListener("change",updateSaleAttribution);
$("applicationRows").addEventListener("click",async e=>{
 const approve=e.target.closest("[data-app-approve]");
 const reject=e.target.closest("[data-app-reject]");
 if(approve){
   const id=approve.dataset.appApprove;
   const app=state.applications.find(x=>x.id===id);
   if(!app||app.status!=="pending")return;
   if(!confirm("Setujui pendaftaran "+app.full_name+"? Sistem akan membuat ID Creator unik."))return;
   approve.disabled=true;
   try{
     const {data,error}=await db.functions.invoke("creator-auth",{
       body:{action:"approve_application",application_id:id}
     });
     if(error)throw new Error(await edgeErrorMessage(error));
     if(!data?.ok)throw new Error(data?.error||"Persetujuan creator gagal.");
     await loadAll();
     msg("applicationMsg","Pendaftaran disetujui. ID Creator: "+(data.creator?.creator_code||"berhasil dibuat")+". Akun login creator sudah disiapkan.");
     setPage("applications");
   }catch(err){await handleError("applicationMsg",err);}
   finally{approve.disabled=false;}
   return;
 }
 if(reject){
   const id=reject.dataset.appReject;
   const app=state.applications.find(x=>x.id===id);
   if(!app||app.status!=="pending")return;
   if(!confirm("Tolak pendaftaran "+app.full_name+"?"))return;
   reject.disabled=true;
   try{
     const {error}=await db.from("creator_applications").update({status:"rejected",reviewed_at:new Date().toISOString()}).eq("id",id).eq("status","pending");
     if(error)throw error;
     await loadAll();
     msg("applicationMsg","Pendaftaran creator ditolak.");
   }catch(err){await handleError("applicationMsg",err);}
   finally{reject.disabled=false;}
 }
});
$("creatorRows").addEventListener("click",async e=>{
 const copy=e.target.closest("[data-copy-creator]");
 if(copy){
   const creator=state.creators.find(x=>x.id===copy.dataset.copyCreator);
   if(!creator?.creator_code)return;
   try{await navigator.clipboard.writeText(creator.creator_code);copy.textContent="Tersalin";setTimeout(()=>{copy.textContent="Salin ID";},1400);}
   catch(err){prompt("Salin ID Creator ini:",creator.creator_code);}
   return;
 }
 const b=e.target.closest("[data-save-creator]");
 if(!b)return;
 const id=b.dataset.saveCreator,status=document.querySelector('[data-status="'+id+'"]').value;
 b.disabled=true;
 try{const {error}=await db.from("creators").update({status}).eq("id",id);if(error)throw error;await loadAll();}
 catch(err){alert("Gagal mengubah creator: "+err.message);}
 finally{b.disabled=false;}
});
$("videoRows").addEventListener("click",async e=>{const b=e.target.closest("[data-save-video]");if(!b)return;const id=b.dataset.saveVideo,status=document.querySelector('[data-vstatus="'+id+'"]').value,admin_notes=document.querySelector('[data-vnote="'+id+'"]').value;b.disabled=true;try{const {error}=await db.from("videos").update({status,admin_notes,updated_at:new Date().toISOString()}).eq("id",id);if(error)throw error;await loadAll();}catch(err){alert("Gagal menyimpan video: "+err.message);}finally{b.disabled=false;}});
$("productForm").addEventListener("submit",async e=>{e.preventDefault();const b=e.currentTarget.querySelector("button");b.disabled=true;try{const d=Object.fromEntries(new FormData(e.currentTarget));const payload={name:d.name,category:d.category||null,platform:d.platform,affiliate_url:d.affiliate_url||null,description:d.description||null,commission_basis:d.commission_basis?Number(d.commission_basis):null,is_active:true};const {error}=await db.from("products").insert(payload);if(error)throw error;e.currentTarget.reset();msg("productMsg","Produk berhasil disimpan.");await loadAll();}catch(err){await handleError("productMsg",err);}finally{b.disabled=false;}});
$("productRows").addEventListener("click",async e=>{const b=e.target.closest("[data-toggle-product]");if(!b)return;const p=state.products.find(x=>x.id===b.dataset.toggleProduct);if(!p)return;b.disabled=true;try{const {error}=await db.from("products").update({is_active:!p.is_active}).eq("id",p.id);if(error)throw error;await loadAll();}catch(err){alert("Gagal mengubah produk: "+err.message);}finally{b.disabled=false;}});
$("saleForm").addEventListener("submit",async e=>{e.preventDefault();const b=e.currentTarget.querySelector("button");b.disabled=true;try{const d=Object.fromEntries(new FormData(e.currentTarget));const publication=state.publications.find(p=>p.id===d.publication_id);if(d.publication_id&&!publication)throw new Error("Kode publikasi tidak ditemukan. Muat ulang halaman.");const publicationVideo=publication?state.videos.find(v=>v.id===publication.video_id):null;if(publication&&!publicationVideo)throw new Error("Video pemilik publikasi tidak ditemukan.");const creatorId=publication?publicationVideo.creator_id:d.creator_id;const videoId=publication?publicationVideo.id:(d.video_id||null);if(!creatorId)throw new Error("Pilih creator atau kode publikasi terlebih dahulu.");const verified=e.currentTarget.elements.verified.checked;const amount=Number(d.sale_amount);const commission=Number(d.commission_amount||0);if(!verified&&commission>0)throw new Error("Komisi tidak boleh dibuat sebelum penjualan diverifikasi.");const sale={publication_id:publication?.id||null,creator_id:creatorId,video_id:videoId,product_id:d.product_id||null,platform:d.platform,external_order_ref:d.external_order_ref||null,sale_amount:amount,verified,sold_at:d.sold_at?new Date(d.sold_at+"T12:00:00").toISOString():null};const {data,error}=await db.from("affiliate_sales").insert(sale).select("id").single();if(error)throw error;if(verified&&commission>0){const {error:ce}=await db.from("commissions").insert({sale_id:data.id,creator_id:creatorId,amount:commission,status:"pending"});if(ce)throw new Error("Penjualan tersimpan, tetapi komisi gagal dibuat: "+ce.message);}e.currentTarget.reset();updateSaleAttribution();msg("saleMsg","Penjualan tersimpan ke "+(publication?publication.tracking_code:creatorName(creatorId))+". "+(verified&&commission>0?"Komisi dibuat dengan status pending.":"Komisi belum dibuat karena belum diverifikasi atau nilai belum diisi."));await loadAll();}catch(err){await handleError("saleMsg",err);}finally{b.disabled=false;}});
$("commissionRows").addEventListener("click",async e=>{const b=e.target.closest("[data-save-commission]");if(!b)return;const id=b.dataset.saveCommission,status=document.querySelector('[data-cstatus="'+id+'"]').value;b.disabled=true;try{const {error}=await db.from("commissions").update({status}).eq("id",id);if(error)throw error;await loadAll();}catch(err){alert("Gagal memperbarui komisi: "+err.message);}finally{b.disabled=false;}});
$("publicationRows").addEventListener("click",async e=>{const b=e.target.closest("[data-copy-tracking]");if(!b)return;const p=state.publications.find(x=>x.id===b.dataset.copyTracking);if(!p?.tracking_code)return;try{await navigator.clipboard.writeText(p.tracking_code);b.textContent="Tersalin";setTimeout(()=>{b.textContent="Salin";},1400);}catch(err){prompt("Salin kode tracking publikasi ini:",p.tracking_code);}});
$("publicationForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const form=e.currentTarget,b=form.querySelector("button");
 const d=Object.fromEntries(new FormData(form));
 const postUrl=String(d.post_url||"").trim();
 if(d.status==="published"&&!postUrl){msg("pubMsg","Link video yang sudah tayang wajib diisi.",true);return;}
 if(postUrl){
   let parsed;
   try{parsed=new URL(postUrl);}catch{msg("pubMsg","Format link publikasi tidak valid.",true);return;}
   const host=parsed.hostname.toLowerCase();
   const valid=d.platform==="tiktok"
     ? (host==="tiktok.com"||host.endsWith(".tiktok.com"))
     : (host==="facebook.com"||host.endsWith(".facebook.com")||host==="fb.watch");
   if(!valid){msg("pubMsg",d.platform==="tiktok"?"Untuk TikTok, masukkan link dari tiktok.com.":"Untuk Facebook, masukkan link dari facebook.com atau fb.watch.",true);return;}
 }
 b.disabled=true;b.textContent="Menyimpan link...";
 try{
   const payload={
     video_id:d.video_id,
     platform:d.platform,
     post_url:postUrl||null,
     status:d.status,
     published_at:d.status==="published"?new Date().toISOString():null
   };
   const {data:savedPublication,error}=await db.from("publications").upsert(payload,{onConflict:"video_id,platform"}).select("id,tracking_code").single();
   if(error)throw error;
   form.reset();
   msg("pubMsg","Publikasi "+(d.platform==="tiktok"?"TikTok":"Facebook")+" berhasil tersimpan. Kode tracking: "+savedPublication.tracking_code+". Gunakan kode ini saat mencocokkan laporan penjualan.");
   await loadAll();
   setPage("publications");
 }catch(err){await handleError("pubMsg",err);}
 finally{b.disabled=false;b.textContent="Simpan link ke dashboard";}
});
(async()=>{const {data:{session}}=await db.auth.getSession();if(session?.user){state.user=session.user;if(guard()){try{startApplicationNotifications();await loadAll();setPage("overview");}catch(err){$("authGate").classList.remove("hidden");$("adminShell").classList.add("hidden");msg("authMsg",err.message,true);}}else{await db.auth.signOut();state.user=null;}}})();
db.auth.onAuthStateChange((_event,session)=>{state.user=session?.user||null;if(state.user?.app_metadata?.role==="admin")guard();});
})();
