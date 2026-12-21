// Local Node-API adapter for the optional native yaAGC comparison only.
// One machine at a time. Let the game provide all external sensor data,
// omit the socket server and debugger, and observe the two output channels
// directly. The external sources are fetched and compiled in a temp folder.
#include <node_api.h>
#include <stdio.h>
#include <string.h>
#include "agc_engine.h"
int DebugMode;
static agc_t cpu;
static uint32_t queue[512],start,end;
void UnblockSocket(int n){}
FILE *rfopen(const char *n,const char *m){return fopen(n,m);}
void BacktraceAdd(agc_t *s,int cause){}
int ChannelInput(agc_t *s){return 0;}
void ChannelRoutine(agc_t *s){}
void ShiftToDeda(agc_t *s,int n){}
void RequestRadarData(agc_t *s){}
void ChannelOutput(agc_t *s,int ch,int v){
 if(ch==7)s->OutputChannel7=v&0160;
 if(ch==010 || ch==011)queue[end++&511]=(ch<<16)|(v&077777);
}
static napi_value reset(napi_env e,napi_callback_info info){
 napi_value p,mem;
 size_t argc=1;
 char name[1024];
 napi_get_cb_info(e,info,&argc,&p,NULL,NULL);
 napi_get_value_string_utf8(e,p,name,sizeof(name),NULL);
 memset(&cpu,0,sizeof(cpu));
 if(agc_engine_init(&cpu,name,NULL,0)){napi_throw_error(e,NULL,"Cannot initialise reference");return NULL;}
 start=end=0;
 napi_create_external_arraybuffer(e,cpu.Erasable,sizeof(cpu.Erasable),NULL,NULL,&mem);
 return mem;
}
static napi_value input(napi_env e,napi_callback_info info){
 napi_value p[2];
 size_t argc=2;
 uint32_t ch,n;
 napi_get_cb_info(e,info,&argc,p,NULL,NULL);
 napi_get_value_uint32(e,p[0],&ch);
 napi_get_value_uint32(e,p[1],&n);
 WriteIO(&cpu,ch,n);
 if(ch==015 && n)cpu.InterruptRequests[5]=1;
 if(ch==016 && (n&31))cpu.InterruptRequests[6]=1;
 return NULL;
}
static napi_value step(napi_env e,napi_callback_info info){
 agc_engine(&cpu);
 return NULL;
}
static napi_value output(napi_env e,napi_callback_info info){
 napi_value n;
 napi_create_uint32(e,start<end?queue[start++&511]:0,&n);
 return n;
}
NAPI_MODULE_INIT(){
 napi_property_descriptor callbacks[]={
  {"reset",NULL,reset,NULL,NULL,NULL,napi_default,NULL},
  {"packet_write",NULL,input,NULL,NULL,NULL,napi_default,NULL},
  {"packet_read",NULL,output,NULL,NULL,NULL,napi_default,NULL},
  {"cpu_step",NULL,step,NULL,NULL,NULL,napi_default,NULL}
 };
 napi_define_properties(env,exports,4,callbacks);
 return exports;
}
