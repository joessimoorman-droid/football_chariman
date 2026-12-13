// Firebase project settings for cloud saves. These values are meant to be
// public: they identify the project, and the Firestore security rules in
// firestore.rules decide who may read or write each save.
//
// Set this to null to hide everything to do with cloud saves.
export const firebaseConfig: {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
} | null = {
  apiKey: 'AIzaSyBUTrFWfcEIgjwJbggiQi3_28v694VQZSs',
  authDomain: 'football-chairman-834bd.firebaseapp.com',
  projectId: 'football-chairman-834bd',
  storageBucket: 'football-chairman-834bd.firebasestorage.app',
  messagingSenderId: '629682439812',
  appId: '1:629682439812:web:f7c2383932e1166746a4d1',
};
