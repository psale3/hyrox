export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { boot } = await import("./lib/boot");
  try {
    await boot();
  } catch (error) {
    console.error("Boot will retry on the next request:", error instanceof Error ? error.message : error);
  }
}
