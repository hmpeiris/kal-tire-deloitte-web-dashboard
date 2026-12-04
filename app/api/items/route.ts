import { iterationItems } from "@/lib/ado";
import { protectedRoute } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_PATHS = 12;

export const GET = protectedRoute(async (request) => {
  const params = request.nextUrl.searchParams;
  const paths = [...new Set(params.getAll("path").map((path) => path.trim()).filter(Boolean))];
  if (!paths.length || paths.length > MAX_PATHS || paths.some((path) => path.length > 500)) {
    throw new RangeError(`Provide between 1 and ${MAX_PATHS} iteration paths.`);
  }
  let asOf: Date | undefined;
  const value = params.get("asOf");
  if (value) {
    asOf = new Date(value);
    if (Number.isNaN(asOf.getTime())) throw new RangeError("asOf must be an ISO date-time.");
    if (asOf.getTime() > Date.now()) asOf = undefined;
  }
  return iterationItems(paths, asOf, Number(params.get("refresh")) || 0);
});
