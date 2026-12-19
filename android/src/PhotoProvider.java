package cn.xiujian.repair;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.util.UUID;

// One unguessable, temporary camera or share file per operation. Only the
// selected camera / share target receives a grant for that specific URI.
public final class PhotoProvider extends ContentProvider {
    static final String AUTHORITY="cn.xiujian.repair.photos";
    static Uri fresh() {
        return new Uri.Builder().scheme("content").authority(AUTHORITY)
            .appendPath(UUID.randomUUID().toString()+".jpg").build();
    }
    static File file(Context context, Uri uri) {
        String name=uri.getLastPathSegment();
        if (!AUTHORITY.equals(uri.getAuthority()) || uri.getPathSegments().size()!=1 ||
            name==null || !name.matches("[a-f0-9-]{36}[.]jpg")) throw new SecurityException();
        return new File(context.getCacheDir(),name);
    }
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri uri){return "image/jpeg";}
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        File f=file(getContext(),uri);
        return ParcelFileDescriptor.open(f,ParcelFileDescriptor.parseMode(mode));
    }
    @Override public Cursor query(Uri uri,String[] projection,String where,String[] args,String order) {
        File f=file(getContext(),uri);
        String[] columns=projection==null ? new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
        MatrixCursor result=new MatrixCursor(columns,1);
        MatrixCursor.RowBuilder row=result.newRow();
        for(String col:columns){
            if(OpenableColumns.DISPLAY_NAME.equals(col))row.add(f.getName());
            else if(OpenableColumns.SIZE.equals(col))row.add(f.length());
            else row.add(null);
        }
        return result;
    }
    @Override public Uri insert(Uri uri,ContentValues values){throw new UnsupportedOperationException();}
    @Override public int delete(Uri uri,String where,String[] args){throw new UnsupportedOperationException();}
    @Override public int update(Uri uri,ContentValues values,String where,String[] args){throw new UnsupportedOperationException();}
}
