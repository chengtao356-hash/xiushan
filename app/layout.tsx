import type { Metadata, Viewport } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "修见 · AI 房屋修缮预览",
  description: "拍摄房屋现状，在本机模拟墙面、顶面和地面修缮效果，比较并保存方案。",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/favicon.svg", apple: "/icon192.png" },
  appleWebApp: {capable:true,title:"修见",statusBarStyle:"default"},
};
export const viewport: Viewport = { width:"device-width",initialScale:1,viewportFit:"cover",themeColor:"#ffffff" };
export default function RootLayout({children}:{children:React.ReactNode}){
  return <html lang="zh-CN"><body>{children}</body></html>
}
