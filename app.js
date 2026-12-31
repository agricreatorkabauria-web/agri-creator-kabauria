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
  let creatorId = null;
  let ensurePromise = null;
  const byId = (id) => document.getElementById(id);
  const formData = (form) => Object.fromEntries(new FormData(form).entries());
  const setMessage = (id, message, error = false) => {
    const el = byId(id);
    if (!el) return;
    el.textContent = message;
    el.style.color = error ? "#b42318" : "#68756d";
  };
  const rupiah = (n) => new Intl.NumberFormat("id-ID", {style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n || 0));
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
      const meta = currentUser.user_metadata || {};
      const fullName = meta.full_name || currentUser.email?.split("@")[0] || "Creator";
      const phone = meta.phone || "";
      const p = await db.from("profiles").upsert(
        {id:currentUser.id, full_name:fullName, phone},
        {onConflict:"id"}
      );
      if (p.error) throw p.error;

      const existing = await db.from("creators").select("id,display_name,contact_phone,status").eq("user_id",currentUser.id).maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) {
        creatorId = existing.data.id;
        return existing.data;
      }
      const created = await db.from("creators").insert({
        user_id:currentUser.id,
        display_name:fullName,
        contact_phone:phone
      }).select("id,display_name,contact_phone,status").single();
      if (created.error) throw created.error;
      creatorId = created.data.id;
      return created.data;
    })();
    try { return await ensurePromise; }
    finally { ensurePromise = null; }
  }

  async function refreshDashboard() {
    if (!currentUser) return;
    try {
      const creator = await ensureCreator();
      const [videos, commissions] = await Promise.all([
        db.from("videos").select("id,title,description,status,created_at,admin_notes").eq("creator_id",creator.id).order("created_at",{ascending:false}),
        db.from("commissions").select("amount,status,created_at").eq("creator_id",creator.id).order("created_at",{ascending:false})
      ]);
      if (videos.error) throw videos.error;
      if (commissions.error) throw commissions.error;
      const videoRows = videos.data || [];
      const commissionRows = commissions.data || [];
      const paid = commissionRows.filter(x=>x.status==="paid").reduce((a,x)=>a+Number(x.amount||0),0);
      const total = commissionRows.reduce((a,x)=>a+Number(x.amount||0),0);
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
          const productMatch = (v.description || "").match(/Produk:\s*([^\n]+)/);
          safeCell(tr,productMatch ? productMatch[1] : "—");
          safeCell(tr,(v.created_at||"").slice(0,10));
          safeCell(tr,v.status);
          body.appendChild(tr);
        }
      }
      const earningsBody = document.querySelector("#earnings .table-wrap tbody");
      if (earningsBody) earningsBody.replaceChildren();
      const earningsStats = document.querySelectorAll("#earnings .stats .stat strong");
      if (earningsStats.length) {
        earningsStats[0].textContent=rupiah(total);
        earningsStats[1].textContent=rupiah(commissionRows.filter(x=>x.status==="pending").reduce((a,x)=>a+Number(x.amount||0),0));
        earningsStats[2].textContent=rupiah(commissionRows.filter(x=>x.status==="approved").reduce((a,x)=>a+Number(x.amount||0),0));
        earningsStats[3].textContent=rupiah(paid);
      }
    } catch (err) {
      console.error(err);
      setMessage("loginMsg","Akun berhasil masuk, tetapi data creator belum dapat dimuat: "+err.message,true);
    }
  }

  function updateSessionUI() {
    byId("userStatus").textContent = currentUser ? (currentUser.email || "Creator") : "Belum login";
    byId("userAvatar").textContent = currentUser ? (currentUser.email || "C").charAt(0).toUpperCase() : "C";
    byId("logoutBtn").style.display = currentUser ? "inline-block" : "none";
    document.querySelectorAll('.nav button[data-page="submit"],.nav button[data-page="videos"],.nav button[data-page="earnings"]').forEach(b=>b.style.display=currentUser?"block":"none");
    document.querySelectorAll('.nav button[data-page="admin"]').forEach(b=>b.style.display=currentUser?.app_metadata?.role==="admin"?"block":"none");
  }

  document.querySelectorAll(".nav button").forEach(b => b.addEventListener("click",()=>{if(b.dataset.page==="admin"){window.location.href="./admin/";return;}window.showPage(b.dataset.page);}));

  byId("registerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d=formData(e.currentTarget);
    const button=e.currentTarget.querySelector('button[type="submit"]');
    button.disabled=true;button.textContent="Memproses...";
    try {
      const {data,error}=await db.auth.signUp({
        email:d.email,
        password:d.password,
        options:{
          data:{full_name:d.full_name,phone:d.whatsapp,tiktok_username:d.tiktok_username||"",city:d.city||"",notes:d.notes||""},
          emailRedirectTo:window.location.href.split("#")[0]
        }
      });
      if(error) throw error;
      if(data.session) {
        currentUser=data.user;
        await ensureCreator();
        updateSessionUI(); await refreshDashboard();
        setMessage("registerMsg","Pendaftaran berhasil. Akun creator Anda berstatus menunggu persetujuan admin.");
        window.showPage("home");
      } else {
        setMessage("registerMsg","Akun dibuat. Silakan cek email untuk konfirmasi, lalu login. Setelah login profil creator akan dibuat otomatis.");
      }
    } catch(err) { setMessage("registerMsg",err.message,true); }
    finally {button.disabled=false;button.textContent="Kirim pendaftaran";}
  });

  byId("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d=formData(e.currentTarget), button=e.currentTarget.querySelector('button[type="submit"]');
    button.disabled=true;button.textContent="Memeriksa...";
    try {
      const {data,error}=await db.auth.signInWithPassword({email:d.email,password:d.password});
      if(error) throw error;
      currentUser=data.user; updateSessionUI(); await refreshDashboard();
      setMessage("loginMsg","Login berhasil.");
      window.showPage("home");
    } catch(err) {setMessage("loginMsg",err.message,true);}
    finally {button.disabled=false;button.textContent="Masuk";}
  });

  byId("logoutBtn").addEventListener("click", async () => {
    const {error}=await db.auth.signOut();
    if(error){alert("Gagal keluar: "+error.message);return;}
    currentUser=null;creatorId=null;updateSessionUI();window.showPage("login");
  });

  byId("videoForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const d=formData(e.currentTarget),button=e.currentTarget.querySelector('button[type="submit"]');
    if(!currentUser){setMessage("videoMsg","Silakan login terlebih dahulu.",true);window.showPage("login");return;}
    button.disabled=true;button.textContent="Mengirim...";
    try {
      const creator=await ensureCreator();
      const {error}=await db.from("videos").insert({
        creator_id:creator.id,
        title:d.title,
        description:"Produk: "+(d.product_name||"-")+"\nLink video: "+d.video_link+"\nCatatan: "+(d.notes||"-"),
        storage_provider:"external_link",
        storage_url:d.video_link,
        status:"menunggu_pemeriksaan"
      });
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
    if(currentUser){await refreshDashboard();window.showPage("home");}
    else window.showPage("home");
  })();

  db.auth.onAuthStateChange(async (_event,session)=>{
    currentUser=session?.user||null;
    updateSessionUI();
    if(currentUser) await refreshDashboard();
  });
})();
