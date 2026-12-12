document.addEventListener("DOMContentLoaded", initMonetization);

let moneyUser=null;
const moneyDB=()=>window.vibeSupabase;
const moneyEsc=value=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;");
const moneyDate=value=>value?new Date(value).toLocaleDateString("pt-PT"):"—";
const moneyAmount=(value,currency="EUR")=>new Intl.NumberFormat("pt-PT",{style:"currency",currency}).format(Number(value||0));

async function initMonetization(){
  const status=document.getElementById("monetizationStatus");
  const planForm=document.getElementById("planForm");
  const connectButton=document.getElementById("connectStripeButton");
  if(connectButton&&!connectButton.dataset.bound){
    connectButton.addEventListener("click",startStripeOnboarding);
    connectButton.dataset.bound="1";
  }
  // Liga o botão antes de consultar a tabela: um erro de leitura não pode
  // deixar o formulário sem ação.
  if(planForm&&!planForm.dataset.submitBound){
    planForm.addEventListener("submit",savePlan);
    planForm.dataset.submitBound="1";
  }
  try{
    const session=await window.vibeSession?.();
    moneyUser=session?.user||null;
    if(!moneyUser){
      status.textContent="Inicia sessão no VibeHub para consultar compras, assinaturas e vendas.";
      document.querySelectorAll(".money-grid").forEach(x=>x.style.display="none");
      return;
    }
    await Promise.all([loadPlan(),loadPremiumPostPrices(),loadPurchases(),loadSubscriptions(),loadSales(),loadCreatorSubscriptions(),loadPaymentAccount()]);
    status.textContent="Sessão ativa. O painel está em modo de preparação: ainda não são aceites nem cobrados pagamentos.";
  }catch(error){
    status.textContent="Não foi possível carregar o painel. Atualiza a página e tenta novamente.";
    console.error("VibeHub monetização:",error);
  }
}

async function loadPlan(){
  const db=moneyDB();
  const price=document.getElementById("currentPlan");
  const input=document.getElementById("monthlyPrice");
  const {data,error}=await db.from("creator_subscription_plans")
    .select("monthly_price,currency,enabled")
    .eq("creator_id",moneyUser.id).maybeSingle();
  if(error){price.textContent="Não foi possível carregar o plano.";return;}
  if(data){
    price.textContent=moneyAmount(data.monthly_price,data.currency);
    input.value=Number(data.monthly_price).toFixed(2);
  }else{
    price.textContent="Sem plano definido";
  }
}

async function savePlan(event){
  event.preventDefault();
  const db=moneyDB();
  const msg=document.getElementById("monetizationStatus");
  const amount=Number(document.getElementById("monthlyPrice").value);
  if(!Number.isFinite(amount)||amount<0.5||amount>500){msg.textContent="Indica um preço mensal entre 0,50 € e 500 €.";return;}
  msg.textContent="A guardar o plano como rascunho…";
  const existing=await db.from("creator_subscription_plans").select("creator_id").eq("creator_id",moneyUser.id).maybeSingle();
  let result;
  if(existing.data){
    result=await db.from("creator_subscription_plans").update({monthly_price:amount}).eq("creator_id",moneyUser.id);
  }else{
    result=await db.from("creator_subscription_plans").insert({creator_id:moneyUser.id,monthly_price:amount});
  }
  if(result.error){msg.textContent="Não foi possível guardar: "+result.error.message;return;}
  document.getElementById("currentPlan").textContent=moneyAmount(amount);
  msg.textContent="Preço guardado como rascunho. O plano continua desativado e não pode receber assinaturas.";
}

async function loadPurchases(){
  const el=document.getElementById("purchaseList");
  const {data,error}=await moneyDB().from("post_purchases").select("post_id,creator_id,amount,currency,status,purchased_at,created_at").eq("buyer_id",moneyUser.id).order("created_at",{ascending:false});
  if(error){el.textContent="Não foi possível carregar as compras.";return;}
  el.innerHTML=data?.length?data.map(x=>`<div class="money-item"><strong>Publicação ${moneyEsc(x.post_id.slice(0,8))}</strong><small>${moneyAmount(x.amount,x.currency)} · ${moneyEsc(x.status)} · ${moneyDate(x.purchased_at||x.created_at)}</small></div>`).join(""):'<div class="money-muted">Ainda não tens compras.</div>';
}

async function loadSubscriptions(){
  const el=document.getElementById("subscriptionList");
  const {data,error}=await moneyDB().from("creator_subscriptions").select("creator_id,amount,currency,status,current_period_end").eq("subscriber_id",moneyUser.id).order("created_at",{ascending:false});
  if(error){el.textContent="Não foi possível carregar as assinaturas.";return;}
  el.innerHTML=data?.length?data.map(x=>`<div class="money-item"><strong>Criador ${moneyEsc(x.creator_id.slice(0,8))}</strong><small>${moneyAmount(x.amount,x.currency)} / mês · ${moneyEsc(x.status)} · até ${moneyDate(x.current_period_end)}</small></div>`).join(""):'<div class="money-muted">Ainda não tens assinaturas.</div>';
}

async function loadSales(){
  const el=document.getElementById("salesList");
  const {data,error}=await moneyDB().from("post_purchases").select("post_id,buyer_id,amount,currency,status,purchased_at,created_at").eq("creator_id",moneyUser.id).order("created_at",{ascending:false});
  if(error){el.textContent="Não foi possível carregar as vendas.";return;}
  el.innerHTML=data?.length?data.map(x=>`<div class="money-item"><strong>Publicação ${moneyEsc(x.post_id.slice(0,8))}</strong><small>${moneyAmount(x.amount,x.currency)} · ${moneyEsc(x.status)} · ${moneyDate(x.purchased_at||x.created_at)}</small></div>`).join(""):'<div class="money-muted">Ainda não tens vendas.</div>';
}

async function loadCreatorSubscriptions(){
  const el=document.getElementById("creatorSubscriptionList");
  const {data,error}=await moneyDB().from("creator_subscriptions").select("subscriber_id,amount,currency,status,current_period_end").eq("creator_id",moneyUser.id).order("created_at",{ascending:false});
  if(error){el.textContent="Não foi possível carregar os subscritores.";return;}
  el.innerHTML=data?.length?data.map(x=>`<div class="money-item"><strong>Subscritor ${moneyEsc(x.subscriber_id.slice(0,8))}</strong><small>${moneyAmount(x.amount,x.currency)} / mês · ${moneyEsc(x.status)} · até ${moneyDate(x.current_period_end)}</small></div>`).join(""):'<div class="money-muted">Ainda não tens subscritores.</div>';
}

 
async function loadPremiumPostPrices(){
  const el=document.getElementById("premiumPostPrices");
  const {data,error}=await moneyDB().from("posts")
    .select("id,title,price,access_type,created_at")
    .eq("creator_id",moneyUser.id)
    .eq("access_type","premium")
    .order("created_at",{ascending:false});
  if(error){el.textContent="Não foi possível carregar as tuas publicações Premium.";return;}
  if(!data?.length){el.innerHTML='<div class="money-muted">Ainda não tens publicações Premium.</div>';return;}
  el.innerHTML=data.map(post=>{
    const title=post.title?.trim()||("Publicação "+String(post.id).slice(0,8));
    return `<form class="money-item money-post-row" data-premium-price-form data-post-id="${moneyEsc(post.id)}">
      <div><strong>${moneyEsc(title)}</strong><small>Preço atual: ${moneyAmount(post.price||0)}</small></div>
      <input type="number" name="price" min="0.50" max="500" step="0.01" value="${Number(post.price||0).toFixed(2)}" required aria-label="Preço individual em euros">
      <button class="btn primary" type="submit">Guardar preço</button>
    </form>`;
  }).join("");
  el.querySelectorAll("[data-premium-price-form]").forEach(form=>form.addEventListener("submit",saveIndividualPostPrice));
}

async function saveIndividualPostPrice(event){
  event.preventDefault();
  const form=event.currentTarget;
  const postId=form.dataset.postId;
  const amount=Number(new FormData(form).get("price"));
  const status=document.getElementById("monetizationStatus");
  if(!Number.isFinite(amount)||amount<0.5||amount>500){
    status.textContent="Indica um preço individual entre 0,50 € e 500 €.";
    return;
  }
  const button=form.querySelector("button[type=submit]");
  button.disabled=true;
  button.textContent="A guardar…";
  status.textContent="A guardar o preço individual como rascunho…";
  const {data,error}=await moneyDB().from("posts")
    .update({price:amount})
    .eq("id",postId)
    .eq("creator_id",moneyUser.id)
    .eq("access_type","premium")
    .select("id,price")
    .maybeSingle();
  button.disabled=false;
  button.textContent="Guardar preço";
  if(error||!data){
    status.textContent="Não foi possível guardar o preço. Confirma que a publicação ainda é tua e está Premium.";
    return;
  }
  const small=form.querySelector("small");
  if(small)small.textContent="Preço atual: "+moneyAmount(data.price);
  status.textContent="Preço individual guardado como rascunho. Não foi efetuada qualquer cobrança.";
}

async function loadPaymentAccount(){
  const status=document.getElementById("paymentAccountStatus");
  const button=document.getElementById("connectStripeButton");
  if(!status||!button)return;
  const {data,error}=await moneyDB().from("creator_payment_accounts")
    .select("stripe_account_id,onboarding_status")
    .eq("creator_id",moneyUser.id).maybeSingle();
  if(error){
    status.textContent="Não foi possível consultar a ligação Stripe.";
    return;
  }
  if(data?.stripe_account_id){
    status.textContent="Conta Stripe criada. Estado da verificação: "+(data.onboarding_status||"pendente")+".";
    button.textContent="Continuar verificação Stripe";
  }else{
    status.textContent="Ainda não tens uma conta Stripe ligada.";
    button.textContent="Ligar conta Stripe (teste)";
  }
}

async function startStripeOnboarding(){
  const button=document.getElementById("connectStripeButton");
  const status=document.getElementById("paymentAccountStatus");
  if(!button||!status)return;
  if(!moneyUser){
    status.textContent="Inicia sessão no VibeHub antes de ligares a tua conta Stripe.";
    return;
  }
  button.disabled=true;
  button.textContent="A preparar ligação…";
  status.textContent="A pedir à Stripe um link seguro de verificação…";
  try{
    const {data,error}=await moneyDB().functions.invoke("create-connect-onboarding",{body:{}});
    if(error){
      let detail=data;
      try{
        if(error.context&&typeof error.context.json==="function") detail=await error.context.json();
      }catch(_){}
      if(Array.isArray(detail?.missing)&&detail.missing.length){
        throw new Error("Falta configurar no Supabase: "+detail.missing.join(", ")+".");
      }
      throw new Error(detail?.error||error.message||"Não foi possível iniciar a verificação.");
    }
    if(!data?.onboarding_url)throw new Error(data?.error||"Não foi possível iniciar a verificação.");
    window.location.assign(data.onboarding_url);
  }catch(error){
    status.textContent=error.message||"Não foi possível ligar à Stripe.";
    button.disabled=false;
    button.textContent="Tentar novamente";
  }
}
