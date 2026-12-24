import React, { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

export const themes = {
  dark: { bg:'#0D1619', surface:'#162327', border:'#2A3B3E', text:'#F0F7F4', muted:'#A3B9B7', primary:'#8DE3B3', onPrimary:'#10261B', soft:'#223D35', red:'#FF9C99', warning:'#E8BF76', dark:true },
  light: { bg:'#F1F5F2', surface:'#FFFFFF', border:'#D9E4DE', text:'#142B24', muted:'#587064', primary:'#196F50', onPrimary:'#FFFFFF', soft:'#E1F2E6', red:'#B52E43', warning:'#91641D', dark:false },
};
export const ThemeContext = createContext(themes.dark);
export const useTheme = () => useContext(ThemeContext);
export const cap = (s='') => s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
export const week = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export const weekday = () => (new Date().getDay()+6)%7;
export const fmt = (n) => Number(n || 0).toLocaleString();
export const time = (n=0) => Math.floor(n/60).toString().padStart(2,'0') + ':' + (n%60).toString().padStart(2,'0');
export const message = (e) => e?.message || 'Something went wrong. Please retry.';
export const confirm = (title, detail, onPress) => Alert.alert(title,detail,[{text:'Cancel',style:'cancel'},{text:'Confirm',style:'destructive',onPress}]);

export function Icon({name,size=22,color}) { const c=useTheme(); return <Ionicons name={name} size={size} color={color||c.text}/>; }
export function Txt({children,kind='body',color,style,...props}) {
  const c=useTheme(); return <Text {...props} style={[{color:color||c.text,fontSize:16,lineHeight:23}, kind==='title'&&{fontSize:32,lineHeight:38,fontWeight:'800',letterSpacing:-1.2},kind==='h2'&&{fontSize:21,lineHeight:27,fontWeight:'800',letterSpacing:-.45},kind==='h3'&&{fontSize:17,lineHeight:23,fontWeight:'700'},kind==='small'&&{fontSize:13,lineHeight:18,color:color||c.muted},kind==='metric'&&{fontSize:33,lineHeight:39,fontWeight:'800',letterSpacing:-1},kind==='label'&&{fontSize:12,lineHeight:16,fontWeight:'700',color:color||c.muted,letterSpacing:.5},style]}>{children}</Text>;
}
export function Card({children,style}) {const c=useTheme();return <View style={[{backgroundColor:c.surface,borderColor:c.border,borderWidth:1,borderRadius:22,padding:16,gap:12},style]}>{children}</View>;}
export function Row({children,style}) {return <View style={[{flexDirection:'row',alignItems:'center',gap:10},style]}>{children}</View>}
export function Section({title,children,action,onAction}) {const c=useTheme();return <View style={{gap:12}}><Row><Txt kind="h2" style={{flex:1}}>{title}</Txt>{!!action&&<Pressable onPress={onAction} hitSlop={8}><Txt color={c.primary} kind="small" style={{fontWeight:'800'}}>{action}</Txt></Pressable>}</Row>{children}</View>}
export function Button({label,onPress,icon,variant='primary',busy,disabled,style}) {
  const c=useTheme(), fg=variant==='primary'?c.onPrimary:variant==='danger'?c.red:c.text;
  return <Pressable accessibilityRole="button" accessibilityState={{disabled:!!(busy||disabled)}} disabled={busy||disabled} onPress={onPress} style={({pressed})=>[{minHeight:50,borderRadius:16,paddingHorizontal:15,paddingVertical:12,backgroundColor:variant==='primary'?c.primary:variant==='secondary'?c.soft:c.surface,borderWidth:variant==='primary'?0:1,borderColor:c.border,justifyContent:'center',alignItems:'center',flexDirection:'row',gap:8,opacity:(disabled||busy) ? .4 : pressed ? .8 : 1},style]}>
    {busy?<ActivityIndicator color={fg}/>:<>{icon&&<Icon name={icon} color={fg} size={19}/>}<Txt color={fg} style={{fontWeight:'800',textAlign:'center',fontSize:15}}>{label}</Txt></>}
  </Pressable>;
}
export function IconButton({name,onPress,label,disabled}) {const c=useTheme();return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} hitSlop={5} onPress={onPress} style={({pressed})=>({width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:14,backgroundColor:c.surface,borderWidth:1,borderColor:c.border,opacity:disabled ? .4 : pressed ? .75 : 1})}><Icon name={name}/></Pressable>}
export function Field({label,style,inputStyle,...props}) {
  const c=useTheme(); return <View style={[{gap:6},style]}>{label&&<Txt kind="label">{label}</Txt>}<TextInput placeholderTextColor={c.muted} selectionColor={c.primary} autoCapitalize="none" {...props} style={[{minHeight:50,padding:13,borderRadius:14,borderWidth:1,borderColor:c.border,backgroundColor:c.surface,color:c.text,fontSize:16},props.multiline&&{minHeight:90,textAlignVertical:'top'},inputStyle]}/></View>
}
export function Chip({label,selected,onPress}) {const c=useTheme();return <Pressable accessibilityRole="button" accessibilityState={{selected:!!selected}} onPress={onPress} style={{borderColor:selected?c.primary:c.border,borderWidth:1,backgroundColor:selected?c.soft:c.surface,borderRadius:30,paddingVertical:10,paddingHorizontal:14}}><Txt color={selected?c.primary:c.text} kind="small" style={{fontWeight:'700'}}>{label}</Txt></Pressable>}
export function Choices({values,value,onChange,multiple=false}) {return <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{values.map(v=>{let item=typeof v==='string'||typeof v==='number'?{value:v,label:typeof v==='number'?String(v):cap(v)}:v;let sel=multiple?value.includes(item.value):value===item.value;return <Chip key={item.value} label={item.label} selected={sel} onPress={()=>onChange(multiple?(sel?value.filter(x=>x!==item.value):[...value,item.value]):item.value)}/>})}</View>}
export function Screen({children,refreshControl,style}) {return <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[{paddingHorizontal:18,paddingTop:14,paddingBottom:30,gap:20},style]} refreshControl={refreshControl}>{children}</ScrollView>}
export function Header({title,subtitle,onBack,right}) {return <View style={{gap:12}}><Row>{onBack&&<IconButton label="Go back" name="chevron-back" onPress={onBack}/>}<View style={{flex:1}}><Txt kind="title">{title}</Txt>{subtitle&&<Txt kind="small">{subtitle}</Txt>}</View>{right}</Row></View>}
export function ErrorBox({error,retry}) {const c=useTheme();return error?<Card style={{borderColor:c.red}}><Txt color={c.red}>{typeof error==='string'?error:message(error)}</Txt>{retry&&<Button label="Try again" variant="secondary" onPress={retry}/>}</Card>:null;}
export function Loading({label='Loading…'}) {const c=useTheme();return <View style={{flex:1,justifyContent:'center',alignItems:'center',padding:30,gap:12,minHeight:140}}><ActivityIndicator size="large" color={c.primary}/><Txt kind="small">{label}</Txt></View>}
export function Empty({title,detail,icon='barbell-outline',action,onAction}) {const c=useTheme();return <Card style={{alignItems:'center',padding:24}}><View style={{backgroundColor:c.soft,padding:14,borderRadius:18}}><Icon name={icon} color={c.primary} size={28}/></View><Txt kind="h2" style={{textAlign:'center'}}>{title}</Txt><Txt kind="small" style={{textAlign:'center'}}>{detail}</Txt>{action&&<Button label={action} onPress={onAction} style={{alignSelf:'stretch'}}/>}</Card>}
export function Meter({value,max=1}) {const c=useTheme();return <View style={{height:9,borderRadius:10,backgroundColor:c.border,overflow:'hidden'}}><View style={{width:Math.max(0,Math.min(100,max?100*value/max:0))+'%',height:9,borderRadius:10,backgroundColor:c.primary}}/></View>}
export function Stat({label,value,icon,unit}) {const c=useTheme();return <Card style={{flex:1,minWidth:0,gap:6}}><Icon name={icon} color={c.primary} size={21}/><Txt kind="metric" adjustsFontSizeToFit numberOfLines={1}>{value}</Txt><Txt kind="small">{label}{unit?' · '+unit:''}</Txt></Card>}
export function useLoad(loader,deps=[]) {
  const [data,setData]=useState(null),[error,setError]=useState(null),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0);
  useEffect(()=>{let live=true;setLoading(true);setError(null);Promise.resolve().then(loader).then(v=>{if(live)setData(v)}).catch(e=>{if(live)setError(e)}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[...deps,revision]);
  return {data,error,loading,reload:()=>setRevision(v=>v+1),setData};
}
