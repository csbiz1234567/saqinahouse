if(process.env.VERIFY_SAQINA_SYNC==='1'){
 const {syncReady}=await import('../server/peekaa-order-sync.js')
 if(!/^(sk|rk|rkcs)_test_/.test(process.env.STRIPE_TEST_SECRET_KEY||'')||process.env.STRIPE_SECRET_KEY)throw Error('Expected Stripe test only')
 if(!await syncReady())throw Error('Peekaa did not confirm merchant and branch permissions')
 console.log('Verified Peekaa sales connection and Stripe sandbox isolation')
}
