export async function portalAuth(sdk,initializeApp,config,{adminMode,instagramReturn,reload}){
 // Separate Firebase storage by portal and tab. Never reuse the old default app's user.
 const app=initializeApp(config,adminMode?'madds-admin':'madds-client');
 const auth=sdk.initializeAuth(app,{
  persistence:sdk.browserSessionPersistence,
  popupRedirectResolver:sdk.browserPopupRedirectResolver
 });
 await auth.authStateReady();
 // Clear restored credentials before attaching the observer that loads protected data.
 if(auth.currentUser&&!reload&&!(adminMode&&instagramReturn))await sdk.signOut(auth);
 const provider=new sdk.GoogleAuthProvider();
 provider.setCustomParameters({prompt:'select_account'});
 return {auth,chooseAccount:()=>sdk.signInWithPopup(auth,provider)};
}
