# YES Finance

สมุดบันทึกการเทรด TFEX ใช้ได้ทั้งมือถือและคอมพิวเตอร์ หน้าเว็บอยู่บน GitHub Pages ส่วนบัญชีผู้ใช้และข้อมูลอยู่ใน Firebase

## เปิดระบบสมาชิก (ทำครั้งเดียว)

1. สร้างโปรเจกต์ที่ https://console.firebase.google.com
2. **Authentication > Sign-in method** เปิด Email/Password
3. **Authentication > Settings > Password policy** ตั้งขั้นต่ำ 8 ตัวอักษร
4. **Firestore Database** สร้างฐานข้อมูลแบบ production mode แล้ววางเนื้อหาของ `firestore.rules` ในแท็บ Rules และกด Publish
5. **Project settings > Your apps** เพิ่ม Web app แล้วนำค่า `apiKey`, `authDomain`, `projectId`, `appId` มาใส่ใน `config.js`

ห้ามเปิดฐานข้อมูลด้วย test mode เพราะคนอื่นจะอ่านข้อมูลทุกคนได้

## ไฟล์

- `index.html`, `styles.css`, `app.js` หน้าจอ
- `store.js` ข้อมูลและรายการสินค้าเริ่มต้น
- `firebase.js`, `config.js` ล็อกอินและฐานข้อมูล
- `firestore.rules` กฎที่ให้แต่ละคนเข้าถึงเฉพาะข้อมูลของตัวเอง
- `csv.js` นำเข้าและส่งออก CSV
- `sw.js`, `manifest.webmanifest`, `icons/` ส่วนที่ทำให้ติดตั้งเป็นแอปได้

ค่าคอมเริ่มต้นอ้างอิงประกาศบัวหลวง ช่องทางออนไลน์ ขั้นแรก มีผล 1 ส.ค. 2569 ผู้ใช้แก้เองได้ในหน้าตั้งค่า
