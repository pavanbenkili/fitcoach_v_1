import React,{useState} from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { api } from './api';
import { Button, Card, Choices, ErrorBox, Field, Header, Icon, Loading, Row, Screen, Txt, useLoad, useTheme, message } from './ui';

export function AuthScreen({onLogin}) {
  const c=useTheme(),[register,setRegister]=useState(false),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[visible,setVisible]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(null),[notice,setNotice]=useState('');
  async function submit(){
    if(busy)return;
    if(!email.trim()||!password||(register&&!name.trim())) {setError('Enter all required fields.');return}
    setBusy(true);setError(null);setNotice('');
    try {
      const result=await api(register?'/auth/register':'/auth/login',{method:'POST',auth:false,body:{email:email.trim().toLowerCase(),password,...(register?{name:name.trim()}: {})}});
      if(result.pendingApproval){setNotice(result.message);setRegister(false);setPassword('');}
      else if(result.token) await onLogin(result.token);
      else throw new Error('The server did not return a session.');
    }catch(e){setError(message(e))}finally{setBusy(false)}
  }
  return <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}><Screen style={{flexGrow:1,justifyContent:'center',paddingVertical:36}}>
    <View style={{alignItems:'flex-start',gap:14}}>
      <View style={{padding:16,borderRadius:23,backgroundColor:c.primary}}><Icon name="barbell" size={36} color={c.onPrimary}/></View>
      <Txt kind="label" color={c.primary}>FITCOACH</Txt><Txt kind="title" style={{fontSize:42,lineHeight:47}}>Train with a plan.</Txt><Txt color={c.muted}>Your workouts, progress and a personal coach in one place.</Txt>
    </View>
    <Card style={{padding:20,gap:15}}>
      <Txt kind="h2">{register?'Create your account':'Welcome back'}</Txt>
      {notice?<Txt color={c.primary}>{notice}</Txt>:null}<ErrorBox error={error}/>
      {register&&<Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={60}/>}
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" placeholder="you@example.com"/>
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry={!visible} autoComplete={register?'new-password':'current-password'} maxLength={72} placeholder={register?'8+ characters, letters and number':'Enter password'}/>
      <Button label={visible?'Hide password':'Show password'} icon={visible?'eye-off-outline':'eye-outline'} variant="secondary" onPress={()=>setVisible(v=>!v)}/>
      <Button label={register?'Create account':'Sign in'} icon="arrow-forward" busy={busy} onPress={submit}/>
      <Button variant="secondary" label={register?'Already have an account? Sign in':'New here? Create account'} disabled={busy} onPress={()=>{setRegister(!register);setError(null);setNotice('')}}/>
    </Card>
  </Screen></KeyboardAvoidingView>
}

export function ProfileForm({me,onSaved,onCancel,onSignOut}) {
  const c=useTheme(),p=me.profile||{},[name,setName]=useState(me.user.name||''),[height,setHeight]=useState(p.heightCm?String(p.heightCm):''),[weight,setWeight]=useState(p.weightKg?String(p.weightKg):''),[age,setAge]=useState(p.age?String(p.age):''),[gender,setGender]=useState(p.gender||''),[goal,setGoal]=useState(p.goal||'muscle'),[exp,setExp]=useState(p.experience||'beginner'),[location,setLocation]=useState(p.location||'gym'),[days,setDays]=useState(p.daysPerWeek||4),[minutes,setMinutes]=useState(p.sessionMinutes||60),[equipment,setEquipment]=useState(me.equipment||[]),[injuries,setInjuries]=useState(p.injuries||[]),[busy,setBusy]=useState(false),[error,setError]=useState(null);
  const opts=useLoad(()=>api('/equipment'),[]);
  async function save(){
    const h=Number(height),w=Number(weight),a=Number(age);
    if(!name.trim()||!Number.isFinite(h)||h<100||h>250||!Number.isFinite(w)||w<30||w>300||(age&&(!Number.isInteger(a)||a<13||a>100))){setError('Enter a name, valid height (100–250 cm), weight (30–300 kg), and optionally age (13–100).');return}
    setError(null);setBusy(true);
    try { const updated=await api('/profile',{method:'PUT',body:{name:name.trim(),heightCm:h,weightKg:w,...(age?{age:a}:{}),...(gender?{gender}:{}),goal,experience:exp,location,daysPerWeek:days,sessionMinutes:minutes,equipment:equipment.length?equipment:['bodyweight'],injuries}});onSaved(updated); }
    catch(e){setError(message(e))}finally{setBusy(false)}
  }
  return <Screen><Header title={me.profile?'Edit profile':'Make it yours'} subtitle={me.profile?'Update your training preferences.':'Tell us how you train. We’ll use this to personalize your plan.'} onBack={onCancel} right={!onCancel&&onSignOut?<Button label="Sign out" variant="secondary" onPress={onSignOut}/>:null}/>
    <Card><Txt kind="h2">About you</Txt><Field label="Name" value={name} onChangeText={setName} autoCapitalize="words"/><Row><Field label="Height (cm)" value={height} onChangeText={setHeight} keyboardType="decimal-pad" style={{flex:1}}/><Field label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" style={{flex:1}}/></Row><Field label="Age (optional)" value={age} onChangeText={setAge} keyboardType="number-pad"/><Txt kind="label">Gender (optional)</Txt><Choices values={[{value:'',label:'Skip'},'male','female','other']} value={gender} onChange={setGender}/></Card>
    <Card><Txt kind="h2">Your training</Txt><Txt kind="label">Goal</Txt><Choices values={['muscle','strength','cardio','fat_loss','general']} value={goal} onChange={setGoal}/><Txt kind="label">Experience</Txt><Choices values={['beginner','intermediate','advanced']} value={exp} onChange={setExp}/><Txt kind="label">Location</Txt><Choices values={['home','gym']} value={location} onChange={setLocation}/><Txt kind="label">Days a week</Txt><Choices values={[2,3,4,5,6]} value={days} onChange={setDays}/><Txt kind="label">Session minutes</Txt><Choices values={[20,30,45,60,75,90,120]} value={minutes} onChange={setMinutes}/></Card>
    <Card><Txt kind="h2">Equipment available</Txt>{opts.loading?<Loading/>:opts.error?<ErrorBox error={opts.error} retry={opts.reload}/>:<Choices values={(opts.data||[]).filter(x=>location==='gym'||x.homeFriendly||equipment.includes(x.key)).map(x=>({value:x.key,label:x.name}))} value={equipment} multiple onChange={setEquipment}/>}<Txt kind="small">Select the equipment you can safely use.</Txt></Card>
    <Card><Txt kind="h2">Areas to avoid</Txt><Choices values={['knee','lower_back','shoulder','wrist','elbow']} value={injuries} multiple onChange={setInjuries}/><Txt kind="small">FitCoach is not medical advice. Seek professional guidance for pain or injuries.</Txt></Card>
    <ErrorBox error={error}/><Button label="Save training profile" icon="checkmark" busy={busy} disabled={opts.loading||!!opts.error} onPress={save}/>
  </Screen>
}
