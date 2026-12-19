package cn.xiujian.repair;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;

public final class MainActivity extends Activity {
    private WebView view;
    private ValueCallback<Uri[]> pending;
    private Uri capture;
    private static final int CAMERA=10, GALLERY=11;
    private static final String HOST="appassets.androidplatform.net";

    private void message(String text){
        runOnUiThread(()->Toast.makeText(this,text,Toast.LENGTH_LONG).show());
    }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        File[] expired=getCacheDir().listFiles((d,n)->n.matches("[a-f0-9-]{36}[.]jpg"));
        if(expired!=null)for(File f:expired)if(f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
        view=new WebView(this);
        if(android.os.Build.VERSION.SDK_INT>=35){
            view.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets i=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                v.setPadding(i.left,i.top,i.right,i.bottom);return insets;
            });
        }
        setContentView(view);
        WebSettings s=view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        view.addJavascriptInterface(new Exporter(),"Xiujian");
        view.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                String path=u.getPath();
                if(HOST.equals(u.getHost())&&"https".equals(u.getScheme())&&path!=null&&path.matches("/[A-Za-z0-9_-]+[.][a-z]+")){
                    String type=path.endsWith(".js")?"text/javascript":path.endsWith(".css")?"text/css":
                        path.endsWith(".webp")?"image/webp":path.endsWith(".png")?"image/png":
                        path.endsWith(".svg")?"image/svg+xml":path.endsWith(".html")?"text/html":"application/json";
                    try {return new WebResourceResponse(type,"UTF-8",getAssets().open(path.substring(1)));}
                    catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        view.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(pending!=null)pending.onReceiveValue(null);
                pending=cb;
                try{
                    if(params.isCaptureEnabled()){
                        capture=PhotoProvider.fresh();
                        PhotoProvider.file(MainActivity.this,capture).createNewFile();
                        Intent take=new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        take.putExtra(MediaStore.EXTRA_OUTPUT,capture);
                        take.setClipData(ClipData.newRawUri("photo",capture));
                        take.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                        startActivityForResult(take,CAMERA);
                    }else{
                        startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),GALLERY);
                    }
                }catch(Exception e){pending.onReceiveValue(null);pending=null;message("未能打开相机或相册，请检查系统设置。");}
                return true;
            }
        });
        view.loadUrl("https://"+HOST+"/index.html");
    }
    @Override protected void onActivityResult(int request,int status,Intent data){
        super.onActivityResult(request,status,data);
        if(pending==null)return;
        Uri uri=null;
        if(request==CAMERA&&capture!=null){
            revokeUriPermission(capture,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            File file=PhotoProvider.file(this,capture);
            if(status==RESULT_OK && file.length()>0)uri=capture;
            else {file.delete();if(status==RESULT_OK)message("相机未返回照片，请重新拍摄。");}
            capture=null;
        }else if(request==GALLERY&&status==RESULT_OK&&data!=null&&data.getData()!=null&&
                "content".equals(data.getData().getScheme()))uri=data.getData();
        pending.onReceiveValue(uri==null?null:new Uri[]{uri});pending=null;
    }
    public final class Exporter {
        @JavascriptInterface public void exportJpeg(String encoded,boolean share){
            try{
                if(encoded==null || encoded.length()>24000000)throw new IOException();
                byte[] data=Base64.decode(encoded,Base64.DEFAULT);
                if(data.length<4 || data[0]!=(byte)255 || data[1]!=(byte)216)throw new IOException();
                if(share){
                    Uri uri=PhotoProvider.fresh();
                    try(OutputStream out=new FileOutputStream(PhotoProvider.file(MainActivity.this,uri))){out.write(data);}
                    runOnUiThread(()->{
                        Intent i=new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM,uri);
                        i.setClipData(ClipData.newRawUri("preview",uri));
                        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        try{startActivity(Intent.createChooser(i,"分享修缮预览"));}catch(ActivityNotFoundException e){message("当前没有可用的分享应用。");}
                    });
                    return;
                }
                ContentValues values=new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME,"修见-"+System.currentTimeMillis()+".jpg");
                values.put(MediaStore.Images.Media.MIME_TYPE,"image/jpeg");
                values.put(MediaStore.Images.Media.RELATIVE_PATH,"Pictures/Xiujian");
                values.put(MediaStore.Images.Media.IS_PENDING,1);
                ContentResolver resolver=getContentResolver();
                Uri dest=resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,values);
                if(dest==null)throw new IOException();
                try{
                    try(OutputStream out=resolver.openOutputStream(dest)){if(out==null)throw new IOException();out.write(data);}
                    values.clear();values.put(MediaStore.Images.Media.IS_PENDING,0);
                    if(resolver.update(dest,values,null,null)==0)throw new IOException();
                }catch(Exception e){resolver.delete(dest,null,null);throw e;}
                message("已保存到相册 Xiujian");
            }catch(Exception e){message("图片导出失败，请检查存储空间后重试。");}
        }
    }
    @Override public void onBackPressed(){
        view.evaluateJavascript("(function(){var b=document.querySelector('dialog[open] .dialogHead button,.preview.full .expand,.libraryHead + .empty button');if(b){b.click();return true;}if(document.querySelector('.library')){document.querySelector('.brand').click();return true;}return false;})()", result->{if(!"true".equals(result))moveTaskToBack(true);});
    }
    @Override protected void onDestroy(){
        if(pending!=null)pending.onReceiveValue(null);
        view.removeJavascriptInterface("Xiujian");view.destroy();
        super.onDestroy();
    }
}
