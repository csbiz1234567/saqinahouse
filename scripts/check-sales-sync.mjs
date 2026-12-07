if(process.env.VERIFY_SAQINA_SYNC==='1'){
 const {syncReady}=await import('../server/peekaa-order-sync.js')
 if(!/^(sk|rk|rkcs)_test_/.test(process.env.STRIPE_TEST_SECRET_KEY||'')||process.env.STRIPE_SECRET_KEY)throw Error('Expected Stripe test only')
 if(!await syncReady())throw Error('Peekaa did not confirm merchant and branch permissions')
 console.log('Verified Peekaa sales connection and Stripe sandbox isolation')
}
if(process.env.VERIFY_SAQINA_SYNC==='1' && process.env.SAQINA_DEMO_REDEEM==='enabled'){
 const {demoReady}=await import('../server/peekaa-order-sync.js')
 if(!await demoReady())throw Error('Demo replay check failed')
 console.log('Verified existing demo voucher receipt replay')
}


// Production uses the real server credentials for both connectors. The test
// wallet's null order is its existing no-write probe. Never log report rows.
if(process.env.VERCEL_ENV==='production'){
 const {redeemTestWallet}=await import('../server/peekaa-order-sync.js')
 const {peekaaReport}=await import('../server/peekaa-report.js')
 const [wallet,report]=await Promise.all([
  redeemTestWallet({p_order:null,p_member:null,p_voucher:null,p_period:null}),
  peekaaReport()
 ])
 if(!wallet.ok||await wallet.json()!==null)throw Error('Saqina server test wallet verification failed')
 if(!Array.isArray(report))throw Error('Saqina server sales report verification failed')
 console.log('Verified Saqina server-only test wallet and sales report')
}
