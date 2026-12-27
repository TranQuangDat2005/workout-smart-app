import {readFileSync,writeFileSync,copyFileSync,mkdirSync} from 'node:fs';

const root='src-tauri/gen/android/app/src/main';
const path=root+'/AndroidManifest.xml';
const manifest=readFileSync(path,'utf8');
if(!manifest.includes('android.permission.INTERNET')||!manifest.includes('<application'))throw Error('Unexpected Android template');
// Exclude personal data and session cookies from Android cloud backup.
writeFileSync(path,manifest.replace(/\sandroid:allowBackup="[^"]*"/g,'')
  .replace('<application','<application android:allowBackup="false"')
  .replace(/android:icon="[^"]*"/,'android:icon="@drawable/workoutsmart"'));
mkdirSync(root+'/res/drawable',{recursive:true});
copyFileSync('src-tauri/icons/icon.png',root+'/res/drawable/workoutsmart.png');
