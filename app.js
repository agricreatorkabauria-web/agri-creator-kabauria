/* AGRI CREATOR KABAURIA — browser client
 * Supabase publishable key is intended for frontend use.
 * RLS enforces ownership. Never add a service_role or secret key here.
 */
(() => {
  "use strict";
  const SUPABASE_URL = "https://glqvogbslefynoyamqxt.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_1_SvRDHwIAsM72oHEQC6nA_zo9FlX0d";
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });

  let currentUser = null;
  let currentCreator = null;
  let creatorId = null;
  let ensurePromise = null;
  let pendingCreatorLogin = null;
  let authTransition = false;
  const byId = (id) => document.getElementById(id);
  const formData = (form) => Object.fromEntries(new FormData(form).entries());
  const setMessage = (id, message, error = false) => {
    const el = byId(id);
    if (!el) return;
    el.textContent = message;
    el.style.color = error ? "#b42318" : "#68756d";
  };
  const rupiah = (n) => new Intl.NumberFormat("id-ID", {style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n || 0));
  const normalizePhone = (value) => {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("0")) digits = "62" + digits.slice(1);
    else if (digits.startsWith("8")) digits = "62" + digits;
    return digits.startsWith("62") && digits.length >= 10 && digits.length <= 15 ? "+" + digits : "";
  };
  const videoMimeFromFile = (file) => {
    if (file?.type?.startsWith("video/")) return file.type;
    const ext = String(file?.name || "").split(".").pop().toLowerCase();
    const byExt = {
      mp4:"video/mp4", m4v:"video/x-m4v", mov:"video/quicktime",
      webm:"video/webm", "3gp":"video/3gpp", mkv:"video/x-matroska",
      avi:"video/x-msvideo", mpg:"video/mpeg", mpeg:"video/mpeg"
    };
    return byExt[ext] || "";
  };
  let firstVideoPreviewUrl = null;
  byId("firstVideoInput").addEventListener("change", () => {
    const file=byId("firstVideoInput").files?.[0];
    const preview=byId("firstVideoPreview");
    if(firstVideoPreviewUrl){URL.revokeObjectURL(firstVideoPreviewUrl);firstVideoPreviewUrl=null;}
    preview.removeAttribute("src");
    preview.classList.add("hidden");
    if(!file){byId("firstVideoInfo").textContent="Pilih satu file video dari HP atau komputer Anda.";return;}
    const mime=videoMimeFromFile(file);
    if(!mime){
      byId("firstVideoInfo").textContent="File tidak dikenali sebagai video. Pilih MP4, MOV, M4V, WEBM, 3GP, MKV, AVI, atau MPEG.";
      byId("firstVideoInfo").style.color="#b42318";
      byId("firstVideoInput").value="";
      return;
    }
    byId("firstVideoInfo").style.color="#68756d";
    const size=file.size<1024*1024
      ? (file.size/1024).toFixed(1)+" KB"
      : (file.size/(1024*1024)).toFixed(2)+" MB";
    byId("firstVideoInfo").textContent="Video dipilih: "+file.name+" • "+size+". File asli belum diunggah ke penyimpanan.";
    firstVideoPreviewUrl=URL.createObjectURL(file);
    preview.src=firstVideoPreviewUrl;
    preview.classList.remove("hidden");
  });

  async function edgeErrorMessage(error) {
    try {
      if (error?.context && typeof error.context.clone === "function") {
        const payload = await error.context.clone().json();
        if (payload?.error) return payload.error;
      }
    } catch {}
    return error?.message || "Permintaan tidak dapat diproses.";
  }
  const safeCell = (tr, value) => {
    const td = document.createElement("td");
    td.textContent = value == null ? "-" : String(value);
    tr.appendChild(td);
  };

  window.showPage = function(name) {
    if (!currentUser && !["home","login","register"].includes(name)) name = "login";
    if (name === "admin" && currentUser?.app_metadata?.role !== "admin") name = "home";
    document.querySelectorAll(".page").forEach(p => p.classList.toggle("active", p.id === name));
    document.querySelectorAll(".nav button").forEach(b => b.classList.toggle("active", b.dataset.page === name));
    const titles = {home:"Selamat datang, Creator!",login:"Login Creator",register:"Pendaftaran Creator",submit:"Kirim Video",videos:"Video Saya",earnings:"Komisi & Penghasilan",admin:"Panel Admin"};
    byId("pageTitle").textContent = titles[name] || "AGRI CREATOR";
    window.scrollTo({top:0,behavior:"smooth"});
  };

  async function ensureCreator() {
    if (!currentUser) return null;
    if (ensurePromise) return ensurePromise;
    ensurePromise = (async () => {
      const existing = await db.from("creators")
        .select("id,creator_code,display_name,contact_phone,status")
        .eq("user_id",currentUser.id)
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data || existing.data.status !== "active") {
        throw new Error("Akun creator belum terhubung atau belum aktif. Hubungi admin.");
      }

      const profile = await db.from("profiles").upsert({
        id:currentUser.id,
        full_name:existing.data.display_name,
        phone:existing.data.contact_phone || ""
      }, {onConflict:"id"});
      if (profile.error) throw profile.error;

      creatorId = existing.data.id;
      currentCreator = existing.data;
      return existing.data;
    })();
    try { return await ensurePromise; }
    finally { ensurePromise = null; }
  }

  async function refreshDashboard() {
    if (!currentUser) return;
    try {
      const creator = await ensureCreator();
      const [videos, commissions] = await Promise.all([
        db.from("videos").select("id,title,description,status,created_at,admin_notes,product_image_url,product_type,product_function").eq("creator_id",creator.id).order("created_at",{ascending:false}),
        db.from("commissions").select("amount,status,created_at,affiliate_commission_amount,creator_share_percent").eq("creator_id",creator.id).order("created_at",{ascending:false})
      ]);
      if (videos.error) throw videos.error;
      if (commissions.error) throw commissions.error;
      const videoRows = videos.data || [];
      const commissionRows = commissions.data || [];
      const publicationResult = videoRows.length
        ? await db.from("publications")
            .select("id,video_id,platform,post_url,published_at,status")
            .in("video_id",videoRows.map(v=>v.id))
            .order("published_at",{ascending:false})
        : {data:[],error:null};
      if (publicationResult.error) throw publicationResult.error;
      const publicationRows = publicationResult.data || [];
      const activeCommissions = commissionRows.filter(x=>x.status!=="cancelled");
      const paid = activeCommissions.filter(x=>x.status==="paid").reduce((a,x)=>a+Number(x.amount||0),0);
      const total = activeCommissions.reduce((a,x)=>a+Number(x.amount||0),0);
      const pub = videoRows.filter(x=>x.status==="sudah_tayang").length;
      const statEls = document.querySelectorAll("#home .stats .stat strong");
      if (statEls[0]) statEls[0].textContent = videoRows.length;
      if (statEls[1]) statEls[1].textContent = pub;
      if (statEls[2]) statEls[2].textContent = "—";
      if (statEls[3]) statEls[3].textContent = rupiah(total);
      const body = byId("videoRows");
      body.replaceChildren();
      if (!videoRows.length) {
        const tr=document.createElement("tr"); const td=document.createElement("td");
        td.colSpan=4;td.textContent="Belum ada video yang dikirim.";tr.appendChild(td);body.appendChild(tr);
      } else {
        for (const v of videoRows) {
          const tr=document.createElement("tr");
          safeCell(tr,v.title);
          safeCell(tr,v.product_type||"Belum diisi");
          const imageCell=document.createElement("td");
          if(v.product_image_url){const imageLink=document.createElement("a");imageLink.href=v.product_image_url;imageLink.target="_blank";imageLink.rel="noopener noreferrer";imageLink.textContent="Lihat gambar";imageLink.className="back";imageCell.appendChild(imageLink);}else{imageCell.textContent="—";}
          tr.appendChild(imageCell);
          safeCell(tr,(v.created_at||"").slice(0,10));
          safeCell(tr,v.status);
          body.appendChild(tr);
        }
      }
      const publicationBody = byId("creatorPublicationRows");
      if (publicationBody) {
        publicationBody.replaceChildren();
        if (!publicationRows.length) {
          const tr=document.createElement("tr"),td=document.createElement("td");
          td.colSpan=5;td.textContent="Belum ada link publikasi untuk video Anda.";
          tr.appendChild(td);publicationBody.appendChild(tr);
        } else {
          const videoLookup=new Map(videoRows.map(v=>[v.id,v]));
          for (const publication of publicationRows) {
            const tr=document.createElement("tr");
            safeCell(tr,videoLookup.get(publication.video_id)?.title||"Video");
            safeCell(tr,publication.platform==="tiktok"?"TikTok":publication.platform==="facebook"?"Facebook":publication.platform);
            safeCell(tr,publication.status);
            safeCell(tr,publication.published_at?new Date(publication.published_at).toLocaleString("id-ID"):"—");
            const td=document.createElement("td");
            if(publication.post_url){
              const link=document.createElement("a");
              link.href=publication.post_url;
              link.target="_blank";
              link.rel="noopener noreferrer";
              link.textContent="Lihat video";
              link.className="back";
              td.appendChild(link);
            } else td.textContent="Link belum tersedia";
            tr.appendChild(td);
            publicationBody.appendChild(tr);
          }
        }
      }

      const earningsBody = byId("creatorCommissionRows");
      if (earningsBody) {
        earningsBody.replaceChildren();
        if (!commissionRows.length) {
          const tr=document.createElement("tr"),td=document.createElement("td");
          td.colSpan=5;td.textContent="Belum ada komisi yang tercatat.";
          tr.appendChild(td);earningsBody.appendChild(tr);
        } else {
          for (const commission of commissionRows) {
            const tr=document.createElement("tr");
            safeCell(tr,commission.created_at?new Date(commission.created_at).toLocaleDateString("id-ID"):"—");
            safeCell(tr,rupiah(commission.affiliate_commission_amount||0));
            safeCell(tr,Number(commission.creator_share_percent||0).toLocaleString("id-ID")+"%");
            safeCell(tr,rupiah(commission.amount||0));
            safeCell(tr,commission.status);
            earningsBody.appendChild(tr);
          }
        }
      }
      const earningsStats = document.querySelectorAll("#earnings .stats .stat strong");
      if (earningsStats.length) {
        earningsStats[0].textContent=rupiah(total);
        earningsStats[1].textContent=rupiah(activeCommissions.filter(x=>x.status==="pending").reduce((a,x)=>a+Number(x.amount||0),0));
        earningsStats[2].textContent=rupiah(activeCommissions.filter(x=>x.status==="approved").reduce((a,x)=>a+Number(x.amount||0),0));
        earningsStats[3].textContent=rupiah(paid);
      }
    } catch (err) {
      console.error(err);
      setMessage("loginMsg","Akun berhasil masuk, tetapi data creator belum dapat dimuat: "+err.message,true);
    }
  }

  function updateSessionUI() {
    byId("userStatus").textContent = currentUser ? (currentCreator?.display_name || currentUser.email || "Creator") : "Belum login";
    byId("userAvatar").textContent = currentUser ? (currentCreator?.display_name || currentUser.email || "C").charAt(0).toUpperCase() : "C";
    byId("logoutBtn").style.display = currentUser ? "inline-block" : "none";
    if (byId("creatorCodeBanner")) byId("creatorCodeBanner").textContent = currentCreator?.creator_code || "—";
    document.querySelectorAll('.nav button[data-page="login"],.nav button[data-page="register"]').forEach(b=>b.style.display=currentUser?"none":"block");
    document.querySelectorAll('.nav button[data-page="submit"],.nav button[data-page="videos"],.nav button[data-page="earnings"]').forEach(b=>b.style.display=currentUser?"block":"none");
    document.querySelectorAll('.nav button[data-page="admin"]').forEach(b=>b.style.display=currentUser?.app_metadata?.role==="admin"?"block":"none");
  }

  document.querySelectorAll(".nav button").forEach(b => b.addEventListener("click",()=>{
    if(b.dataset.page==="admin"){window.location.href="./admin/";return;}
    window.showPage(b.dataset.page);
    if(b.dataset.page==="videos" && currentUser) refreshDashboard();
  }));

  byId("registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form=e.currentTarget;
    const d=formData(form);
    const full_name=(d.full_name||"").trim();
    const phone=normalizePhone(d.phone);
    const file=form.elements.first_video.files?.[0];
    const termsAccepted=form.elements.terms_accepted.checked;
    const mimeType=videoMimeFromFile(file);
    const button=form.querySelector('button[type="submit"]');
    if(full_name.length<2){setMessage("registerMsg","Nama lengkap minimal 2 karakter.",true);return;}
    if(!phone){setMessage("registerMsg","Nomor WhatsApp Indonesia tidak valid. Gunakan nomor aktif, misalnya 08xxxxxxxxxx.",true);return;}
    if(!file || !mimeType || file.size<=0){
      setMessage("registerMsg","Video pertama wajib dipilih. Gunakan file video yang valid.",true);return;
    }
    if(!termsAccepted){
      setMessage("registerMsg","Anda harus menyetujui aturan Creator sebelum mendaftar.",true);return;
    }
    button.disabled=true;button.textContent="Mengirim pendaftaran...";
    try {
      const {error}=await db.from("creator_applications").insert({
        full_name,
        phone,
        first_video_filename:file.name.slice(0,255),
        first_video_mime_type:mimeType,
        first_video_size:file.size,
        terms_accepted:true,
        terms_version:"AGK-CREATOR-TERMS-v1"
      });
      if(error) {
        const message=String(error.message||"").toLowerCase();
        if(error.code==="23505" || message.includes("nomor whatsapp sudah terdaftar")) {
          throw new Error("Nomor WA sudah terdaftar. Gunakan nomor lain atau hubungi admin jika Anda sudah pernah mendaftar.");
        }
        if(error.code==="22023") throw new Error(error.message||"Periksa kembali video dan persetujuan aturan Creator.");
        throw error;
      }
      form.reset();
      if(firstVideoPreviewUrl){URL.revokeObjectURL(firstVideoPreviewUrl);firstVideoPreviewUrl=null;}
      byId("firstVideoPreview").removeAttribute("src");
      byId("firstVideoPreview").classList.add("hidden");
      byId("firstVideoInfo").textContent="Pilih satu file video dari HP atau komputer Anda.";
      setMessage("registerMsg","Pendaftaran berhasil dikirim. Data video pertama dan persetujuan aturan tercatat. Admin akan memeriksa permohonan Anda.");
    } catch(err) { setMessage("registerMsg",err.message,true); }
    finally {button.disabled=false;button.textContent="Kirim Pendaftaran dan Video";}
  });

  async function sendCreatorOtp(creatorCode, phone) {
    const {data,error}=await db.functions.invoke("creator-auth",{
      body:{action:"request_otp",creator_code:creatorCode,phone}
    });
    if(error) throw new Error(await edgeErrorMessage(error));
    if(!data?.ok) throw new Error(data?.error || "OTP tidak dapat dikirim.");
    return data;
  }

  byId("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d=formData(e.currentTarget);
    const creatorCode=String(d.creator_code||"").trim().toUpperCase();
    const phone=normalizePhone(d.phone);
    const button=e.currentTarget.querySelector('button[type="submit"]');
    if(!/^AGK-\d{5}$/.test(creatorCode)){setMessage("loginMsg","Masukkan ID dengan format AGK-12345.",true);return;}
    if(!phone){setMessage("loginMsg","Masukkan nomor HP Indonesia yang valid.",true);return;}
    button.disabled=true;button.textContent="Memeriksa data...";
    try {
      await sendCreatorOtp(creatorCode,phone);
      pendingCreatorLogin={creator_code:creatorCode,phone};
      e.currentTarget.classList.add("hidden");
      byId("otpForm").classList.remove("hidden");
      setMessage("otpMsg","OTP sudah diminta ke WhatsApp "+phone+". Periksa pesan masuk Anda.");
      byId("otpForm").elements.otp.focus();
    } catch(err) {
      setMessage("loginMsg",err.message,true);
    } finally {button.disabled=false;button.textContent="Kirim OTP WhatsApp";}
  });

  byId("otpForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if(!pendingCreatorLogin){setMessage("otpMsg","Silakan mulai login kembali.",true);return;}
    const d=formData(e.currentTarget),token=String(d.otp||"").trim();
    const button=e.currentTarget.querySelector('button[type="submit"]');
    if(!/^\d{6}$/.test(token)){setMessage("otpMsg","Masukkan kode OTP 6 digit.",true);return;}
    button.disabled=true;button.textContent="Memverifikasi...";
    authTransition=true;
    try {
      const {data,error}=await db.auth.verifyOtp({
        phone:pendingCreatorLogin.phone,
        token,
        type:"sms"
      });
      if(error) throw error;
      currentUser=data.user;
      const linked=await db.from("creators")
        .select("id,creator_code,display_name,contact_phone,status")
        .eq("user_id",currentUser.id)
        .eq("creator_code",pendingCreatorLogin.creator_code)
        .eq("status","active")
        .maybeSingle();
      if(linked.error) throw linked.error;
      if(!linked.data) {
        await db.auth.signOut();
        currentUser=null;
        throw new Error("Akun belum terhubung dengan ID Creator ini. Hubungi admin.");
      }
      currentCreator=linked.data;
      creatorId=linked.data.id;
      updateSessionUI();
      await refreshDashboard();
      pendingCreatorLogin=null;
      byId("otpForm").reset();
      byId("otpForm").classList.add("hidden");
      byId("loginForm").classList.remove("hidden");
      setMessage("loginMsg","Login berhasil. Selamat datang, "+currentCreator.display_name+".");
      window.showPage("home");
    } catch(err) {
      setMessage("otpMsg",err.message,true);
    } finally {
      authTransition=false;
      button.disabled=false;button.textContent="Verifikasi dan Login";
    }
  });

  byId("resendOtpBtn").addEventListener("click", async () => {
    if(!pendingCreatorLogin)return;
    const button=byId("resendOtpBtn");button.disabled=true;button.textContent="Mengirim...";
    try {
      await sendCreatorOtp(pendingCreatorLogin.creator_code,pendingCreatorLogin.phone);
      setMessage("otpMsg","OTP baru sudah diminta. Periksa WhatsApp Anda.");
    } catch(err) {setMessage("otpMsg",err.message,true);}
    finally {button.disabled=false;button.textContent="Kirim ulang OTP";}
  });

  byId("changeLoginBtn").addEventListener("click", () => {
    pendingCreatorLogin=null;
    byId("otpForm").reset();
    byId("otpForm").classList.add("hidden");
    byId("loginForm").classList.remove("hidden");
    setMessage("loginMsg","Silakan masukkan kembali ID Creator dan nomor HP.");
  });

  byId("logoutBtn").addEventListener("click", async () => {
    const {error}=await db.auth.signOut();
    if(error){alert("Gagal keluar: "+error.message);return;}
    currentUser=null;currentCreator=null;creatorId=null;pendingCreatorLogin=null;updateSessionUI();window.showPage("login");
  });

  byId("videoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d=formData(e.currentTarget),button=e.currentTarget.querySelector('button[type="submit"]');
    if(!currentUser){setMessage("videoMsg","Silakan login terlebih dahulu.",true);window.showPage("login");return;}
    button.disabled=true;button.textContent="Mengirim...";
    try {
      const creator=await ensureCreator();
      const productImageUrl=String(d.product_image_url||"").trim();
      const productType=String(d.product_type||"").trim();
      const productFunction=String(d.product_function||"").trim();
      let parsedImage;
      try{parsedImage=new URL(productImageUrl);}catch{throw new Error("Masukkan link gambar produk yang valid.");}
      if(!["https:","http:"].includes(parsedImage.protocol))throw new Error("Link gambar harus menggunakan http atau https.");
      if(!productType)throw new Error("Tipe / jenis produk wajib diisi.");
      if(!productFunction)throw new Error("Fungsi / manfaat produk wajib diisi.");
      const {error}=await db.from("videos").insert({
        creator_id:creator.id,
        title:d.title,
        description:"Link video: "+d.video_link+"\\nTipe produk: "+productType+"\\nFungsi produk: "+productFunction+"\\nCatatan: "+(d.notes||"-"),
        product_image_url:productImageUrl,
        product_type:productType,
        product_function:productFunction,
        storage_provider:"external_link",
        storage_url:d.video_link,
        status:"menunggu_pemeriksaan"
      });
      if(error) throw error;
      if(error) throw error;
      e.currentTarget.reset();
      setMessage("videoMsg","Video berhasil dikirim ke antrean admin.");
      await refreshDashboard();
      window.showPage("videos");
    } catch(err) {setMessage("videoMsg","Gagal mengirim: "+err.message,true);}
    finally {button.disabled=false;button.textContent="Kirim data video";}
  });

  byId("admin").querySelector(".panel").innerHTML = "<h3>Panel admin</h3><p class='hint'>Area pengelolaan internal AGRI CREATOR KABAURIA.</p><div class='notice' id='adminNotice'>Akses admin hanya diberikan kepada akun dengan role admin di app_metadata Supabase.</div>";

  (async()=>{
    const {data:{session}}=await db.auth.getSession();
    currentUser=session?.user||null;
    updateSessionUI();
    if(currentUser){await refreshDashboard();updateSessionUI();window.showPage("home");}
    else {
      const requestedTab=new URLSearchParams(window.location.search).get("tab");
      window.showPage(requestedTab==="register"?"register":(requestedTab==="login"?"login":"home"));
    }
  })();

  db.auth.onAuthStateChange(async (_event,session)=>{
    currentUser=session?.user||null;
    updateSessionUI();
    if(currentUser && !authTransition && creatorId) await refreshDashboard();
  });
})();
