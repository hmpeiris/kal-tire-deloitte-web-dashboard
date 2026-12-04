import { iterations } from "@/lib/ado";
import { protectedRoute } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = protectedRoute(async (request) => iterations(Number(request.nextUrl.searchParams.get("refresh")) || 0));
