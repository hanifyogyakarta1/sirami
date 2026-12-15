import {redirect} from "next/navigation"; import {createClient} from "@/lib/supabase/server";
export default async function Home(){const s=createClient();const{data}=await s.auth.getUser();redirect(data.user?"/dashboard":"/login")}
