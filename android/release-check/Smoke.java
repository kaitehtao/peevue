package com.peevue.check;
import android.app.*;
import android.content.Intent;
import android.os.*;
import android.view.accessibility.AccessibilityNodeInfo;
public class Smoke extends Instrumentation {
  public void onCreate(Bundle args){start();}
  AccessibilityNodeInfo find(AccessibilityNodeInfo n,String label){
    if(n==null)return null;
    if(label.contentEquals(String.valueOf(n.getText())) || label.contentEquals(String.valueOf(n.getContentDescription())))return n;
    for(int i=0;i<n.getChildCount();i++){
      AccessibilityNodeInfo child=find(n.getChild(i),label);
      if(child!=null)return child;
    }
    return null;
  }
  String step="";
  void verify(String label,boolean tap){
    step=label;
    // Allow a cold emulator to finish launching before checking the first screen.
    int attempts = label.equals("I Need to Go!") ? 240 : 65;
    for(int i=0;i<attempts;i++){
      SystemClock.sleep(250);
      AccessibilityNodeInfo root=getUiAutomation().getRootInActiveWindow();
      // The disposable API 33 emulator can show a launcher timeout on cold boot.
      // Never dismiss a PEEVUE ANR or an unrelated permission dialog.
      if(root!=null && "android".contentEquals(String.valueOf(root.getPackageName()))
          && find(root,"System UI isn't responding")!=null){
        AccessibilityNodeInfo waitButton=find(root,"Wait");
        if(waitButton!=null)waitButton.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        continue;
      }
      AccessibilityNodeInfo node=find(root,label);
      if(node==null)continue;
      if(!tap)return;
      while(node!=null){
        if(node.isClickable() && node.performAction(AccessibilityNodeInfo.ACTION_CLICK))return;
        node=node.getParent();
      }
    }
    throw new AssertionError(label);
  }
  public void onStart(){
    Bundle out=new Bundle();
    try{
      startActivitySync(new Intent(Intent.ACTION_MAIN).setClassName("com.peevue.android","com.peevue.android.MainActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
      verify("I Need to Go!",false);
      verify("Filters (0)",true);verify("Public access",false);verify("Apply",true);
      verify("Map",true);verify("List",true);verify("Review",true);verify("Camera",false);
      verify("Auto-save this draft on device",false);verify("Back",true);verify("Discard",true);
      verify("Take a photo",false);
      out.putString("verified","finder filters map list review camera autosave discard");
      finish(Activity.RESULT_OK,out);
    }catch(Throwable ex){out.putString("failed",step+" "+ex.getClass().getName());finish(Activity.RESULT_CANCELED,out);}
  }
}
