import React, {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,AppState,Pressable,RefreshControl,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {StatusBar} from 'expo-status-bar';
import {createChiefClient} from '../src/chief-client.mjs';
const labels={objective:'Objectives',knowledge:'Company Brain',decision:'Decision intelligence',measurement:'Business measurements'};
function Button({children,onPress,disabled=false,secondary=false}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button,secondary&&s.secondary,disabled&&s.disabled]}><Text style={secondary?s.light:s.buttonText}>{children}</Text></Pressable>;}
export default function ChiefMobile(){
  const [client]=useState(()=>{try{return createChiefClient({url:process.env.EXPO_PUBLIC_CHIEF_AUTH_URL,key:process.env.EXPO_PUBLIC_CHIEF_AUTH_PUBLISHABLE_KEY});}catch{return null;}});
  const [email,setEmail]=useState(''),[code,setCode]=useState(''),[sent,setSent]=useState(false),[workspace,setWorkspace]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const lock=useRef(false),generation=useRef(0);
  const reset=()=>{generation.current++;setWorkspace(null);setCode('');setSent(false);};
  useEffect(()=>{
    if(!client)return;
    const interval=setInterval(()=>{if(!client.hasSession())setWorkspace(null);},1000);
    const sub=AppState.addEventListener('change',state=>{if(state==='active'&&!client.hasSession())setWorkspace(null);});
    return ()=>{clearInterval(interval);sub.remove();generation.current++;void client.signOut();};
  },[client]);
  async function run(action){
    if(!client||lock.current)return;lock.current=true;setBusy(true);setMessage('');
    const current=generation.current;
    try{await action(current);}catch{if(current===generation.current){if(!client.hasSession())setWorkspace(null);setMessage('Request could not be completed. Check your connection and sign in again.');}}
    finally{lock.current=false;setBusy(false);}
  }
  async function send(){await run(async current=>{await client.requestCode(email);if(current===generation.current){setSent(true);setMessage('If your account is eligible, a code will arrive by email.');}});}
  async function enter(){await run(async current=>{const value=await client.signIn(email,code);if(current===generation.current){setWorkspace(value);setCode('');setMessage('');}});}
  async function refresh(){await run(async current=>{const value=await client.refresh();if(current===generation.current)setWorkspace(value);});}
  function logout(){reset();setEmail('');setMessage('');if(client)void client.signOut();}
  return <SafeAreaView style={s.safe}><StatusBar style="light"/><ScrollView contentContainerStyle={s.page} refreshControl={workspace?<RefreshControl refreshing={busy} onRefresh={()=>void refresh()} tintColor="#efbd70"/>:undefined} keyboardShouldPersistTaps="handled">
    <Text style={s.brand}>CHIEF · INTELLIGENCE PARTNER</Text><Text style={s.title}>{workspace?'Your business intelligence':'Start with clarity.'}</Text>
    {!client?<Text style={s.muted}>Native account configuration is not available in this build.</Text>:workspace?<>
      <Text style={s.muted}>Read-only workspace · {workspace.role} · no execution authority</Text>
      <Button secondary onPress={logout}>Sign out</Button>
      {Object.entries(labels).map(([kind,label])=><View style={s.card} key={kind}><Text style={s.heading}>{label}</Text>{workspace.records.filter(r=>r.kind===kind).length?workspace.records.filter(r=>r.kind===kind).map(r=><View key={r.record_key} style={s.record}><Text style={s.light}>{r.title}</Text><Text style={s.muted}>{r.detail}</Text><Text style={s.small}>{r.classification.replace('_',' ')} · not independently verified</Text></View>):<Text style={s.muted}>No entries.</Text>}</View>)}
      <Button onPress={()=>void refresh()} disabled={busy}>Refresh workspace</Button>
    </>:<View style={s.card}>
      <Text style={s.muted}>Use your existing Chief account. This build does not create accounts.</Text><Text style={s.light}>Email</Text>
      <TextInput accessibilityLabel="Email" style={s.input} value={email} editable={!sent&&!busy} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" onChangeText={setEmail}/>
      {sent?<><Text style={s.light}>Email verification code</Text><TextInput accessibilityLabel="Email verification code" style={s.input} keyboardType="number-pad" autoComplete="one-time-code" value={code} maxLength={8} editable={!busy} onChangeText={setCode}/><Button disabled={busy} onPress={()=>void enter()}>Verify and sign in</Button><Button secondary disabled={busy} onPress={()=>{reset();setMessage('');}}>Change email</Button></>:<Button disabled={busy} onPress={()=>void send()}>Send code</Button>}
    </View>}
    {busy?<ActivityIndicator color="#efbd70"/>:null}{message?<Text accessibilityLiveRegion="polite" style={s.muted}>{message}</Text>:null}
    <Text style={s.small}>Chief prepares recommendations. A recommendation is not authorization to execute.</Text>
  </ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:'#0c0910'},page:{padding:22,gap:15,paddingBottom:45},brand:{color:'#efbd70',fontSize:12,fontWeight:'800',letterSpacing:1.4},title:{fontSize:33,fontWeight:'800',color:'#faf4ef'},heading:{fontSize:19,fontWeight:'700',color:'#efbd70'},light:{color:'#faf4ef',fontSize:16,fontWeight:'600'},muted:{color:'#c1b8c9',fontSize:15,lineHeight:22},small:{color:'#c1b8c9',fontSize:12,lineHeight:18},card:{padding:18,gap:12,borderRadius:16,borderColor:'#665235',borderWidth:1,backgroundColor:'#17121d'},record:{gap:5,paddingVertical:12,borderTopWidth:1,borderTopColor:'#403448'},input:{color:'#faf4ef',backgroundColor:'#241c2c',borderColor:'#665235',borderWidth:1,borderRadius:9,minHeight:48,padding:12,fontSize:16},button:{minHeight:48,justifyContent:'center',alignItems:'center',backgroundColor:'#efbd70',borderRadius:10,padding:12},secondary:{backgroundColor:'#241c2c',borderColor:'#665235',borderWidth:1},disabled:{opacity:0.5},buttonText:{color:'#181009',fontSize:16,fontWeight:'800'}});
