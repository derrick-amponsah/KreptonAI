// Provider-neutral LLM call behind one function, so the provider (decision pending) is swappable.
export async function completeJson(system: string, user: string): Promise<unknown> {
  const res = await fetch(process.env.LLM_API_URL!, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_API_KEY}` },
    body: JSON.stringify({ model: process.env.LLM_MODEL, system, messages: [{ role: "user", content: user }], max_tokens: 4000 }),
  });
  if (!res.ok) throw new Error(`AI service returned ${res.status}`);
  const json = await res.json();
  const text: string = json.content?.[0]?.text ?? json.choices?.[0]?.message?.content ?? "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("AI response had no JSON");
  return JSON.parse(text.slice(start, end + 1));
}
