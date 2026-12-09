import React,{useMemo,useState}from"react";

const money=(minor,currency)=>new Intl.NumberFormat(currency==="GBP"?"en-GB":"en-IN",{style:"currency",currency:currency||"GBP"}).format((minor||0)/100);

export default function StorefrontCommerce({db,store,products}){
 const [cart,setCart]=useState({});
 const [checkout,setCheckout]=useState(false);
 const [customer,setCustomer]=useState({name:"",email:"",phone:"",address:"",city:"",postcode:"",country:"GB"});
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const currency=(store.currency||"GBP").trim().toUpperCase();
 const lines=useMemo(()=>products.flatMap(p=>{const variant=p.variants?.find(v=>v.is_default)||p.variants?.[0];const quantity=cart[variant?.id]||0;return variant&&quantity>0?[{product:p,variant,quantity,lineTotal:variant.price_minor*quantity}]:[]}),[products,cart]);
 const total=lines.reduce((n,x)=>n+x.lineTotal,0);
 const setQty=(id,value)=>setCart(prev=>{const next={...prev};if(value<=0)delete next[id];else next[id]=Math.min(20,Math.floor(value));return next});
 async function pay(e){
  e.preventDefault();setBusy(true);setMessage("");
  try{
   if(!lines.length)throw new Error("Your basket is empty.");
   const {data,error}=await db.functions.invoke("stripe-checkout",{body:{storeSlug:store.slug,items:lines.map(x=>({variantId:x.variant.id,quantity:x.quantity})),customer}});
   if(error)throw error;
   if(!data?.url)throw new Error(data?.error||"Stripe checkout is not configured yet. Ask the store owner to finish payment setup.");
   location.assign(data.url);
  }catch(err){setMessage(err.message||"Checkout could not be started.");setBusy(false)}
 }
 return <div className="sf-commerce">
  <div className="store-products">{products.length?products.map(p=>{const v=p.variants?.find(x=>x.is_default)||p.variants?.[0];const img=Array.isArray(p.images)?p.images[0]:null;const qty=cart[v?.id]||0;return <article className="store-product" key={p.id}>{img&&(typeof img==="string"?<img src={img} alt={p.title}/>:<img src={img.url||img.src} alt={p.title}/>)}<h3>{p.title}</h3><p>{p.description}</p>{v&&<><strong>{money(v.price_minor,currency)}</strong><div className="sf-product-action">{qty?<><button type="button" onClick={()=>setQty(v.id,qty-1)} aria-label={"Remove one "+p.title}>−</button><span>{qty}</span><button type="button" onClick={()=>setQty(v.id,qty+1)} aria-label={"Add one "+p.title}>+</button></>:<button type="button" onClick={()=>setQty(v.id,1)}>Add to basket</button>}</div></>}</article>}):<p className="empty-catalog">No items published yet. The store owner can add products or menu items in the SiteForge workspace.</p>}</div>
  {lines.length>0&&<section className="sf-cart" aria-label="Shopping basket"><div><small>YOUR BASKET</small><h3>{lines.reduce((n,x)=>n+x.quantity,0)} items · {money(total,currency)}</h3></div><button type="button" className="public-cta" onClick={()=>setCheckout(v=>!v)}>{checkout?"Close checkout":"Continue to checkout →"}</button>
   {checkout&&<form className="sf-checkout" onSubmit={pay}><h3>Delivery details</h3><p>Payments are securely processed by Stripe. Your card details are never stored by this store.</p><input required autoComplete="name" placeholder="Full name" value={customer.name} onChange={e=>setCustomer({...customer,name:e.target.value})}/><input required type="email" autoComplete="email" placeholder="Email address" value={customer.email} onChange={e=>setCustomer({...customer,email:e.target.value})}/><input autoComplete="tel" placeholder="Phone (optional)" value={customer.phone} onChange={e=>setCustomer({...customer,phone:e.target.value})}/><input required autoComplete="street-address" placeholder="Address" value={customer.address} onChange={e=>setCustomer({...customer,address:e.target.value})}/><div className="sf-checkout-row"><input required autoComplete="address-level2" placeholder="Town / city" value={customer.city} onChange={e=>setCustomer({...customer,city:e.target.value})}/><input required autoComplete="postal-code" placeholder="Postcode" value={customer.postcode} onChange={e=>setCustomer({...customer,postcode:e.target.value})}/></div><label>Country<select value={customer.country} onChange={e=>setCustomer({...customer,country:e.target.value})}><option value="GB">United Kingdom</option><option value="IE">Ireland</option><option value="US">United States</option><option value="IN">India</option></select></label><div className="sf-cart-total"><span>Total</span><b>{money(total,currency)}</b></div><button className="public-cta" type="submit" disabled={busy}>{busy?"Connecting to Stripe…":"Pay securely with card →"}</button>{message&&<p className="sf-checkout-message" role="alert">{message}</p>}</form>}
  </section>}
 </div>
}
