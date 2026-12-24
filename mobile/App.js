import React,{useCallback,useEffect,useRef,useState} from 'react';
import { Alert, BackHandler, Pressable, View, useColorScheme } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api,clearToken,onUnauthorized,restoreToken,saveToken } from './src/api';
import { AuthScreen,ProfileForm } from './src/auth';
import { AccountScreen,AdminScreen,CoachScreen,ProgressScreen } from './src/account';
import { Builder,CustomExercise,Dashboard,ExercisePreview,LibraryScreen,PlanScreen,StartSheet } from './src/training';
import { WorkoutScreen } from './src/workout';
import { Button,ErrorBox,Icon,Loading,Screen,ThemeContext,Txt,message,themes,useTheme } from './src/ui';

const tabs=[['home','Home','home-outline','home'],['plan','Plan','calendar-outline','calendar'],['moves','Moves','barbell-outline','barbell'],['progress','Progress','stats-chart-outline','stats-chart'],['coach','Coach','chatbubble-ellipses-outline','chatbubble-ellipses']];
function Navigation({tab,onChange}) {
 const c=useTheme();return <View style={{flexDirection:'row',backgroundColor:c.surface,borderColor:c.border,borderTopWidth:1,paddingTop:8,paddingBottom:5,paddingHorizontal:8}}>{tabs.map(([key,label,icon,activeIcon])=><Pressable key={key} onPress={()=>onChange(key)} accessibilityRole="tab" accessibilityState={{selected:tab===key}} style={{flex:1,alignItems:'center',paddingVertical:5,gap:4}}><View style={{backgroundColor:tab===key?c.soft:'transparent',paddingHorizontal:13,paddingVertical:5,borderRadius:14}}><Icon name={tab===key?activeIcon:icon} size={23} color={tab===key?c.primary:c.muted}/></View><Txt color={tab===key?c.primary:c.muted} kind="small" style={{fontWeight:tab===key?'800':'500',fontSize:11}}>{label}</Txt></Pressable>)}</View>
}
function Main({me,setMe,signOut,mode,setMode}) {
 const [tab,setTab]=useState('home'),[route,setRoute]=useState(null),[preview,setPreview]=useState(null),[start,setStart]=useState(null),[revision,setRevision]=useState(0),[themeBusy,setThemeBusy]=useState(false);
 const bump=()=>setRevision(v=>v+1);
 const back=useCallback(()=>{if(preview){setPreview(null);return true}if(start){setStart(null);return true}if(route){setRoute(null);return true}if(tab!=='home'){setTab('home');return true}return false},[tab,route,preview,start]);
 useEffect(()=>{const listener=BackHandler.addEventListener('hardwareBackPress',back);return()=>listener.remove()},[back]);
 async function changeTheme(value){if(themeBusy||value===mode)return;setThemeBusy(true);const previous=mode;setMode(value);try{const t=await api('/me/theme',{method:'PUT',body:{theme:value}});setMe(old=>({...old,user:{...old.user,...t}}))}catch(e){setMode(previous);Alert.alert('Unable to save appearance',message(e))}finally{setThemeBusy(false)}}
 const onStarted=session=>{setStart(null);setRoute({name:'workout',id:session.id,session})};
 const openWorkout=id=>setRoute({name:'workout',id});
 const finish=session=>{setRoute(null);bump();setTab('progress');if(session)Alert.alert('Workout complete','Great work! Your session has been saved.')};
 function openTab(value){setRoute(null);setTab(value)}
 let content;
 if(route?.name==='workout')content=<WorkoutScreen key={route.id} id={route.id} session={route.session} onClose={()=>{setRoute(null);bump()}} onFinished={finish} onPreview={setPreview}/>;
 else if(route?.name==='builder')content=<Builder onClose={()=>setRoute(null)} onSaved={()=>{setRoute(null);bump();setTab('plan')}}/>;
 else if(route?.name==='exercise')content=<CustomExercise exercise={route.exercise} onClose={()=>setRoute(null)} onSaved={()=>{setRoute(null);bump()}}/>;
 else if(route?.name==='profileEdit')content=<ProfileForm me={me} onCancel={()=>setRoute(null)} onSaved={updated=>{setMe(updated);setRoute(null);bump()}}/>;
 else if(route?.name==='admin')content=<AdminScreen me={me} onClose={()=>setRoute(null)}/>;
 else if(tab==='home')content=<Dashboard me={me} go={openTab} onStart={setStart} onResume={openWorkout} onPreview={setPreview} revision={revision}/>;
 else if(tab==='plan')content=<PlanScreen onStart={setStart} onPreview={setPreview} openBuilder={()=>setRoute({name:'builder'})} revision={revision}/>;
 else if(tab==='moves')content=<LibraryScreen onPreview={setPreview} onEdit={exercise=>setRoute({name:'exercise',exercise})} revision={revision}/>;
 else if(tab==='progress')content=<ProgressScreen revision={revision} onHistory={openWorkout}/>;
 else if(tab==='coach')content=<CoachScreen onPlanChanged={bump}/>;
 else content=<AccountScreen me={me} onEdit={()=>setRoute({name:'profileEdit'})} onSignOut={signOut} onTheme={changeTheme} onAdmin={()=>setRoute({name:'admin'})} themeMode={mode}/>;
 return <><View style={{flex:1}}>{content}</View>{!route&&<Navigation tab={tab} onChange={openTab}/>}<ExercisePreview exercise={preview} onClose={()=>setPreview(null)}/>{start&&<StartSheet day={start} onClose={()=>setStart(null)} onStarted={onStarted}/>}</>
}
function Root() {
 const device=useColorScheme(),[mode,setMode]=useState(device==='light'?'light':'dark'),[me,setMe]=useState(null),[loading,setLoading]=useState(true),[bootError,setBootError]=useState(null);
 const c=themes[mode]||themes.dark;
 const identity=useRef(0);
 const hydrate=useCallback(async()=>{
   const id=++identity.current;setLoading(true);setBootError(null);
   try{if(await restoreToken()){const result=await api('/me');if(id===identity.current){setMe(result);setMode(result.user.theme?.startsWith('dark')?'dark':result.user.theme?.startsWith('light')?'light':device==='light'?'light':'dark')}}else setMe(null)}
   catch(e){if(id===identity.current){if(e.status===401)setMe(null);else setBootError(message(e))}}
   finally{if(id===identity.current)setLoading(false)}
 },[]);
 useEffect(()=>{const unsub=onUnauthorized(()=>{identity.current++;setMe(null);setBootError(null);setLoading(false)});hydrate();return unsub},[hydrate]);
 async function login(token){await saveToken(token);try{const result=await api('/me');setMe(result);setMode(result.user.theme?.startsWith('dark')?'dark':result.user.theme?.startsWith('light')?'light':mode)}catch(e){await clearToken().catch(()=>{});throw e}}
 async function logout(){identity.current++;setMe(null);setBootError(null);setLoading(false);const log=api('/auth/logout',{method:'POST'}).catch(()=>{});await clearToken().catch(e=>Alert.alert('Could not clear stored session',message(e)));await log}
 return <ThemeContext.Provider value={c}><SafeAreaView style={{flex:1,backgroundColor:c.bg}} edges={['top','bottom','left','right']}><StatusBar style={c.dark?'light':'dark'}/>
 {loading?<Loading label="Preparing FitCoach…"/>:bootError?<Screen style={{flexGrow:1,justifyContent:'center'}}><Txt kind="title">Connection interrupted</Txt><ErrorBox error={bootError} retry={hydrate}/><Button label="Sign out" variant="secondary" onPress={logout}/></Screen>:!me?<AuthScreen onLogin={login}/>:!me.profile?<ProfileForm me={me} onSaved={setMe} onSignOut={logout}/>:<Main key={me.user.id} me={me} setMe={setMe} signOut={logout} mode={mode} setMode={setMode}/>}
 </SafeAreaView></ThemeContext.Provider>
}
export default function App(){return <SafeAreaProvider><Root/></SafeAreaProvider>}
