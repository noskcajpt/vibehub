exports.handler = async function(event) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ error: "Método não permitido." }) };

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return { statusCode: 500, headers, body: JSON.stringify({ error: "A função de moderação ainda não está configurada no servidor." }) };

  const token = (event.headers.authorization || event.headers.Authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return { statusCode: 401, headers, body: JSON.stringify({ error: "Sessão não encontrada." }) };

  try {
    const authHeaders = { apikey: serviceKey, Authorization: "Bearer " + serviceKey };
    const userResponse = await fetch(url + "/auth/v1/user", { headers: { apikey: serviceKey, Authorization: "Bearer " + token } });
    if (!userResponse.ok) return { statusCode: 401, headers, body: JSON.stringify({ error: "Sessão inválida ou expirada." }) };
    const actor = await userResponse.json();

    let claims = {};
    try { claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")); } catch (_) {}
    if (claims.aal !== "aal2") return { statusCode: 403, headers, body: JSON.stringify({ error: "Confirma a autenticação de dois fatores antes de eliminar perfis." }) };

    const targetId = JSON.parse(event.body || "{}").userId;
    if (!targetId || typeof targetId !== "string" || targetId === actor.id) return { statusCode: 400, headers, body: JSON.stringify({ error: "Não podes eliminar a tua própria conta." }) };

    const actorProfileResponse = await fetch(url + "/rest/v1/profiles?id=eq." + encodeURIComponent(actor.id) + "&select=role", { headers: authHeaders });
    const targetProfileResponse = await fetch(url + "/rest/v1/profiles?id=eq." + encodeURIComponent(targetId) + "&select=role", { headers: authHeaders });
    if (!actorProfileResponse.ok || !targetProfileResponse.ok) throw new Error("Não foi possível validar os perfis.");
    const actorProfiles = await actorProfileResponse.json();
    const targetProfiles = await targetProfileResponse.json();
    const actorRole = actorProfiles[0]?.role;
    const targetRole = targetProfiles[0]?.role;
    if (!["admin", "moderator"].includes(actorRole)) return { statusCode: 403, headers, body: JSON.stringify({ error: "Sem permissões para eliminar perfis." }) };
    if (!targetRole) return { statusCode: 404, headers, body: JSON.stringify({ error: "Perfil não encontrado." }) };
    if (targetRole === "admin") return { statusCode: 403, headers, body: JSON.stringify({ error: "As contas de administrador estão protegidas contra eliminação por esta área." }) };
    if (actorRole === "moderator" && targetRole !== "user") return { statusCode: 403, headers, body: JSON.stringify({ error: "Moderadores só podem eliminar contas de utilizadores." }) };

    const deleteResponse = await fetch(url + "/auth/v1/admin/users/" + encodeURIComponent(targetId), { method: "DELETE", headers: authHeaders });
    if (!deleteResponse.ok) {
      const detail = await deleteResponse.text();
      return { statusCode: 502, headers, body: JSON.stringify({ error: "O Supabase não conseguiu eliminar a conta.", detail }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ success: true }) };
  } catch (error) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: error.message || "Erro interno." }) };
  }
};
