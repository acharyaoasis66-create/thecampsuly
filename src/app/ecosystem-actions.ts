"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export type EcosystemFormState = { error?: string; message?: string };

function requireSupabase() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured.");
  }
}

export async function createCommunity(
  _previous: EcosystemFormState,
  formData: FormData,
): Promise<EcosystemFormState> {
  const parsed = z.object({
    name: z.string().trim().min(2).max(80),
    slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9][a-z0-9-]*$/),
    description: z.string().trim().min(1).max(600),
    rules: z.string().trim().max(2000),
    category: z.string().trim().min(1).max(60),
    visibility: z.enum(["public", "private"]),
  }).safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    description: formData.get("description"),
    rules: formData.get("rules"),
    category: formData.get("category"),
    visibility: formData.get("visibility"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const { error } = await supabase.from("communities").insert({
    owner_id: user.id,
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description,
    rules: parsed.data.rules,
    category: parsed.data.category,
    visibility: parsed.data.visibility,
  });
  if (error) return { error: error.code === "23505" ? "That community address is already taken." : error.message };
  revalidatePath("/communities");
  return { message: "Community created." };
}

export async function joinCommunity(formData: FormData): Promise<void> {
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const communityId = String(formData.get("communityId") ?? "");
  const status = String(formData.get("status") ?? "active") === "pending" ? "pending" : "active";
  const { error } = await supabase.from("community_memberships").insert({
    community_id: communityId,
    user_id: user.id,
    role: "member",
    status,
  });
  if (error && error.code !== "23505") throw new Error(`Could not join this community: ${error.message}`);
  revalidatePath("/communities");
  revalidatePath(`/communities/${communityId}`);
}

export async function leaveCommunity(formData: FormData): Promise<void> {
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const communityId = String(formData.get("communityId") ?? "");
  const { error } = await supabase.from("community_memberships")
    .delete()
    .eq("community_id", communityId)
    .eq("user_id", user.id);
  if (error) throw new Error(`Could not leave this community: ${error.message}`);
  revalidatePath("/communities");
  revalidatePath(`/communities/${communityId}`);
}

export async function createCommunityPost(formData: FormData): Promise<EcosystemFormState> {
  const content = String(formData.get("content") ?? "").trim();
  const communityId = String(formData.get("communityId") ?? "");
  const announcement = formData.get("announcement") === "on";
  if (!communityId) return { error: "Choose a community." };
  if (content.length < 1 || content.length > 3000) return { error: "Post text must contain 1 to 3000 characters." };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const membership = await supabase.from("community_memberships")
    .select("role")
    .eq("community_id", communityId)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!membership.data) return { error: "Join this community before posting." };
  if (announcement && !["owner", "moderator"].includes(membership.data.role)) {
    return { error: "Only community moderators can publish announcements." };
  }
  const { error } = await supabase.from("posts").insert({
    author_id: user.id,
    post_type: "text",
    content,
    audience: "public",
    community_id: communityId,
    is_announcement: announcement,
  });
  if (error) return { error: error.message };
  revalidatePath(`/communities/${communityId}`);
  return { message: "Post published." };
}

export async function createStudyRoom(formData: FormData): Promise<EcosystemFormState> {
  const parsed = z.object({
    title: z.string().trim().min(3).max(100),
    subject: z.string().trim().min(1).max(80),
    description: z.string().trim().max(600),
    objective: z.string().trim().max(300),
    visibility: z.enum(["public", "private"]),
  }).safeParse({
    title: formData.get("title"),
    subject: formData.get("subject"),
    description: formData.get("description"),
    objective: formData.get("objective"),
    visibility: formData.get("visibility"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const { error } = await supabase.from("study_rooms").insert({
    host_id: user.id,
    title: parsed.data.title,
    subject: parsed.data.subject,
    description: parsed.data.description,
    objective: parsed.data.objective || null,
    visibility: parsed.data.visibility,
  });
  if (error) return { error: error.message };
  revalidatePath("/study");
  return { message: "Study room created." };
}

export async function joinStudyRoom(formData: FormData): Promise<void> {
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.from("study_room_participants").insert({
    room_id: String(formData.get("roomId") ?? ""),
    user_id: user.id,
    role: "participant",
  });
  if (error && error.code !== "23505") throw new Error(`Could not join this study room: ${error.message}`);
  revalidatePath("/study");
}

export async function askAcademicQuestion(formData: FormData): Promise<EcosystemFormState> {
  const parsed = z.object({
    title: z.string().trim().min(8).max(180),
    body: z.string().trim().min(1).max(6000),
    subject: z.string().trim().min(1).max(80),
    tags: z.string().trim().max(300),
  }).safeParse({
    title: formData.get("title"),
    body: formData.get("body"),
    subject: formData.get("subject"),
    tags: formData.get("tags"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const tags = [...new Set(parsed.data.tags.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean))].slice(0, 8);
  const { error } = await supabase.from("academic_questions").insert({
    author_id: user.id,
    title: parsed.data.title,
    body: parsed.data.body,
    subject: parsed.data.subject,
    tags,
  });
  if (error) return { error: error.message };
  revalidatePath("/study");
  return { message: "Question published." };
}

export async function answerAcademicQuestion(formData: FormData): Promise<EcosystemFormState> {
  const questionId = String(formData.get("questionId") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!questionId) return { error: "Choose a question." };
  if (body.length < 1 || body.length > 6000) return { error: "Answer text must contain 1 to 6000 characters." };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const { error } = await supabase.from("academic_answers").insert({
    question_id: questionId,
    author_id: user.id,
    body,
  });
  if (error) return { error: error.message };
  revalidatePath("/study");
  revalidatePath(`/study/questions/${questionId}`);
  return { message: "Answer published." };
}

export async function voteAcademicAnswer(formData: FormData): Promise<void> {
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const answerId = String(formData.get("answerId") ?? "");
  const { error } = await supabase.from("academic_answer_votes").insert({
    answer_id: answerId,
    user_id: user.id,
  });
  if (error && error.code !== "23505") throw new Error(`Could not vote for this answer: ${error.message}`);
  revalidatePath("/study");
}

export async function acceptAcademicAnswer(formData: FormData): Promise<EcosystemFormState> {
  const questionId = String(formData.get("questionId") ?? "");
  const answerId = String(formData.get("answerId") ?? "");
  if (!questionId || !answerId) return { error: "Answer details are missing." };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const { error } = await supabase.from("academic_questions")
    .update({ accepted_answer_id: answerId, status: "answered" })
    .eq("id", questionId)
    .eq("author_id", user.id);
  if (error) return { error: error.message };
  revalidatePath("/study");
  revalidatePath(`/study/questions/${questionId}`);
  return { message: "Accepted answer saved." };
}

export async function createStudyResource(formData: FormData): Promise<EcosystemFormState> {
  const parsed = z.object({
    title: z.string().trim().min(3).max(180),
    description: z.string().trim().max(2000),
    subject: z.string().trim().min(1).max(80),
    resourceType: z.enum(["notes", "pdf", "study_guide", "previous_year", "link", "documentation"]),
    externalUrl: z.string().trim().url().optional().or(z.literal("")),
    attribution: z.string().trim().max(300),
  }).safeParse({
    title: formData.get("title"),
    description: formData.get("description"),
    subject: formData.get("subject"),
    resourceType: formData.get("resourceType"),
    externalUrl: formData.get("externalUrl") || "",
    attribution: formData.get("attribution"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const externalUrl = parsed.data.externalUrl || null;
  if (!externalUrl) return { error: "A resource link is required in this version." };
  const { error } = await supabase.from("study_resources").insert({
    author_id: user.id,
    title: parsed.data.title,
    description: parsed.data.description,
    subject: parsed.data.subject,
    resource_type: parsed.data.resourceType,
    external_url: externalUrl,
    storage_path: null,
    attribution: parsed.data.attribution || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/study");
  return { message: "Resource shared." };
}

export async function bookmarkStudyResource(formData: FormData): Promise<void> {
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const resourceId = String(formData.get("resourceId") ?? "");
  const { error } = await supabase.from("study_resource_bookmarks").insert({
    resource_id: resourceId,
    user_id: user.id,
  });
  if (error && error.code !== "23505") throw new Error(`Could not bookmark this resource: ${error.message}`);
  revalidatePath("/study");
}

export async function requestOpportunityPublisher(formData: FormData): Promise<EcosystemFormState> {
  const organizationName = String(formData.get("organizationName") ?? "").trim();
  if (organizationName.length < 2 || organizationName.length > 120) {
    return { error: "Enter an organization name between 2 and 120 characters." };
  }
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const { error } = await supabase.from("opportunity_publishers").insert({
    user_id: user.id,
    organization_name: organizationName,
    verification_status: "pending",
  });
  if (error) return { error: error.code === "23505" ? "A publisher request already exists for this account." : error.message };
  revalidatePath("/opportunities");
  return { message: "Publisher verification request submitted." };
}

export async function createOpportunity(formData: FormData): Promise<EcosystemFormState> {
  const parsed = z.object({
    title: z.string().trim().min(3).max(180),
    organization: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(6000),
    category: z.enum(["internship", "hackathon", "scholarship", "research", "competition", "fellowship", "workshop", "campus_event", "open_source", "entry_level_job"]),
    eligibility: z.string().trim().max(1000),
    location: z.string().trim().max(120),
    remoteStatus: z.enum(["onsite", "remote", "hybrid", "unspecified"]),
    applicationUrl: z.string().trim().url().optional().or(z.literal("")),
    deadline: z.string().trim().optional(),
  }).safeParse({
    title: formData.get("title"),
    organization: formData.get("organization"),
    description: formData.get("description"),
    category: formData.get("category"),
    eligibility: formData.get("eligibility"),
    location: formData.get("location"),
    remoteStatus: formData.get("remoteStatus"),
    applicationUrl: formData.get("applicationUrl") || "",
    deadline: formData.get("deadline"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const publisherResult = await supabase.from("opportunity_publishers")
    .select("id, verification_status")
    .eq("user_id", user.id)
    .maybeSingle();
  if (publisherResult.error) return { error: publisherResult.error.message };
  if (!publisherResult.data || publisherResult.data.verification_status !== "verified") {
    return { error: "Your organization must be verified before publishing opportunities." };
  }
  const deadline = parsed.data.deadline ? new Date(`${parsed.data.deadline}T23:59:59Z`).toISOString() : null;
  const { error } = await supabase.from("opportunities").insert({
    publisher_id: publisherResult.data.id,
    title: parsed.data.title,
    organization: parsed.data.organization,
    description: parsed.data.description,
    category: parsed.data.category,
    eligibility: parsed.data.eligibility,
    location: parsed.data.location || null,
    remote_status: parsed.data.remoteStatus,
    application_url: parsed.data.applicationUrl || null,
    deadline_at: deadline,
    approval_status: "pending",
  });
  if (error) return { error: error.message };
  revalidatePath("/opportunities");
  return { message: "Opportunity submitted for moderation." };
}

export async function saveOpportunity(formData: FormData): Promise<void> {
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { error } = await supabase.from("saved_opportunities").insert({
    opportunity_id: String(formData.get("opportunityId") ?? ""),
    user_id: user.id,
  });
  if (error && error.code !== "23505") throw new Error(`Could not save this opportunity: ${error.message}`);
  revalidatePath("/opportunities");
}

export async function trackOpportunity(formData: FormData): Promise<EcosystemFormState> {
  const opportunityId = String(formData.get("opportunityId") ?? "");
  const status = z.enum(["interested", "applied", "in_progress", "offered", "rejected", "withdrawn"])
    .safeParse(String(formData.get("status") ?? "interested"));
  if (!opportunityId || !status.success) return { error: "Choose a valid application status." };
  requireSupabase();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Your session has expired." };
  const { error } = await supabase.from("application_tracking").upsert({
    opportunity_id: opportunityId,
    user_id: user.id,
    status: status.data,
    applied_at: status.data === "applied" ? new Date().toISOString() : null,
  });
  if (error) return { error: error.message };
  revalidatePath("/opportunities");
  return { message: "Application status saved." };
}

export async function submitCreateCommunity(formData: FormData): Promise<void> {
  const result = await createCommunity({}, formData);
  if (result.error) throw new Error(result.error);
}

export async function submitCommunityPost(formData: FormData): Promise<void> {
  const result = await createCommunityPost(formData);
  if (result.error) throw new Error(result.error);
}

export async function submitStudyRoom(formData: FormData): Promise<void> {
  const result = await createStudyRoom(formData);
  if (result.error) throw new Error(result.error);
}

export async function submitAcademicQuestion(formData: FormData): Promise<void> {
  const result = await askAcademicQuestion(formData);
  if (result.error) throw new Error(result.error);
}

export async function submitAcademicAnswer(formData: FormData): Promise<void> {
  const result = await answerAcademicQuestion(formData);
  if (result.error) throw new Error(result.error);
}

export async function submitAcceptAnswer(formData: FormData): Promise<void> {
  const result = await acceptAcademicAnswer(formData);
  if (result.error) throw new Error(result.error);
}

export async function submitStudyResource(formData: FormData): Promise<void> {
  const result = await createStudyResource(formData);
  if (result.error) throw new Error(result.error);
}

export async function submitPublisherRequest(formData: FormData): Promise<void> {
  const result = await requestOpportunityPublisher(formData);
  if (result.error) throw new Error(result.error);
}

export async function submitOpportunity(formData: FormData): Promise<void> {
  const result = await createOpportunity(formData);
  if (result.error) throw new Error(result.error);
}

export async function submitTrackOpportunity(formData: FormData): Promise<void> {
  const result = await trackOpportunity(formData);
  if (result.error) throw new Error(result.error);
}

export async function startDirectMessage(formData: FormData): Promise<void> {
  requireSupabase();
  const username = String(formData.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    redirect("/messages?error=Enter+a+valid+student+username.");
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { data: recipient, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (profileError) redirect(`/messages?error=${encodeURIComponent("Could not find that student.")}`);
  if (!recipient) redirect("/messages?error=That+student+could+not+be+found.");
  const { data: conversationId, error } = await supabase.rpc("get_or_create_direct_conversation", {
    p_user_id: recipient.id,
  });
  if (error || !conversationId) {
    redirect(`/messages?error=${encodeURIComponent(error?.message ?? "Could not open this conversation.")}`);
  }
  redirect(`/messages/${conversationId}`);
}

export async function createGroupMessage(formData: FormData): Promise<void> {
  requireSupabase();
  const title = String(formData.get("title") ?? "").trim();
  const usernames = [...new Set(
    String(formData.get("usernames") ?? "")
      .split(",")
      .map((username) => username.trim().replace(/^@/, "").toLowerCase())
      .filter(Boolean),
  )];
  if (title.length < 2 || title.length > 80) {
    redirect("/messages?error=Group+name+must+contain+2+to+80+characters.");
  }
  if (usernames.length < 1 || usernames.length > 19 || usernames.some((name) => !/^[a-z0-9_]{3,24}$/.test(name))) {
    redirect("/messages?error=Enter+1+to+19+valid+student+usernames.");
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { data: recipients, error: recipientsError } = await supabase
    .from("profiles")
    .select("id, username")
    .in("username", usernames);
  if (recipientsError) redirect("/messages?error=Could+not+find+those+students.");
  if (recipients.length !== usernames.length) {
    redirect("/messages?error=One+or+more+students+could+not+be+found.");
  }
  const { data: conversationId, error } = await supabase.rpc("create_group_conversation", {
    p_title: title,
    p_member_ids: recipients.map((recipient) => recipient.id),
  });
  if (error || !conversationId) {
    redirect(`/messages?error=${encodeURIComponent(error?.message ?? "Could not create the group.")}`);
  }
  redirect(`/messages/${conversationId}`);
}

export type MessageActionResult =
  | { error: string }
  | { message: { id: string; conversation_id: string; sender_id: string; content: string; created_at: string } };

export async function sendConversationMessage(
  conversationId: string,
  rawContent: string,
): Promise<MessageActionResult> {
  if (!isSupabaseConfigured()) return { error: "Messaging is not configured." };
  const parsed = z.string().trim().min(1).max(4000).safeParse(rawContent);
  if (!parsed.success) return { error: "Message must contain 1 to 4000 characters." };
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Your session has expired. Sign in again." };
  const { data, error } = await supabase
    .from("messages")
    .insert({
      conversation_id: conversationId,
      sender_id: user.id,
      content: parsed.data,
    })
    .select("id, conversation_id, sender_id, content, created_at")
    .single();
  if (error) return { error: `Could not send this message: ${error.message}` };
  return { message: data };
}

export async function markConversationRead(conversationId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured()) return { error: "Messaging is not configured." };
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Your session has expired." };
  const { error } = await supabase
    .from("conversation_members")
    .update({ last_read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .eq("user_id", user.id);
  return error ? { error: `Could not update read status: ${error.message}` } : {};
}

export async function pinConversation(formData: FormData): Promise<void> {
  requireSupabase();
  const conversationId = String(formData.get("conversationId") ?? "");
  const isPinned = String(formData.get("isPinned") ?? "") === "true";
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { error } = await supabase
    .from("conversation_members")
    .update({ is_pinned: !isPinned })
    .eq("conversation_id", conversationId)
    .eq("user_id", user.id);
  if (error) redirect(`/messages?error=${encodeURIComponent(`Could not update this conversation: ${error.message}`)}`);
  revalidatePath("/messages");
}

export async function inviteGroupMembers(formData: FormData): Promise<void> {
  requireSupabase();
  const conversationId = String(formData.get("conversationId") ?? "");
  const usernames = [...new Set(
    String(formData.get("usernames") ?? "")
      .split(",")
      .map((username) => username.trim().replace(/^@/, "").toLowerCase())
      .filter(Boolean),
  )];
  if (!conversationId || usernames.length < 1 || usernames.length > 19) {
    redirect(`/messages/${conversationId}?error=Enter+1+to+19+student+usernames.`);
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { data: recipients, error: recipientsError } = await supabase
    .from("profiles")
    .select("id, username")
    .in("username", usernames);
  if (recipientsError || recipients.length !== usernames.length) {
    redirect(`/messages/${conversationId}?error=One+or+more+students+could+not+be+found.`);
  }
  const { error } = await supabase.rpc("invite_conversation_members", {
    p_conversation_id: conversationId,
    p_user_ids: recipients.map((recipient) => recipient.id),
  });
  if (error) redirect(`/messages/${conversationId}?error=${encodeURIComponent(error.message)}`);
  revalidatePath(`/messages/${conversationId}`);
}

export async function setCommunityModerator(formData: FormData): Promise<void> {
  requireSupabase();
  const communityId = String(formData.get("communityId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const isModerator = String(formData.get("isModerator") ?? "") === "true";
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { error } = await supabase.rpc("set_community_moderator", {
    p_community_id: communityId,
    p_user_id: userId,
    p_is_moderator: isModerator,
  });
  if (error) throw new Error(`Could not update community moderators: ${error.message}`);
  const { data: community } = await supabase.from("communities").select("slug").eq("id", communityId).maybeSingle();
  if (community) revalidatePath(`/communities/${community.slug}`);
}

export async function setCommunityPostPinned(formData: FormData): Promise<void> {
  requireSupabase();
  const communityId = String(formData.get("communityId") ?? "");
  const postId = String(formData.get("postId") ?? "");
  const isPinned = String(formData.get("isPinned") ?? "") === "true";
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { error } = await supabase.rpc("set_community_post_pinned", {
    p_community_id: communityId,
    p_post_id: postId,
    p_is_pinned: !isPinned,
  });
  if (error) throw new Error(`Could not update pinned post: ${error.message}`);
  const { data: community } = await supabase.from("communities").select("slug").eq("id", communityId).maybeSingle();
  if (community) revalidatePath(`/communities/${community.slug}`);
}

export async function reviewCommunityRequest(formData: FormData): Promise<void> {
  requireSupabase();
  const communityId = String(formData.get("communityId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const result = decision === "approve"
    ? await supabase.from("community_memberships")
      .update({ status: "active" })
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .eq("status", "pending")
    : await supabase.from("community_memberships")
      .delete()
      .eq("community_id", communityId)
      .eq("user_id", userId)
      .eq("status", "pending");
  if (result.error) throw new Error(`Could not review membership request: ${result.error.message}`);
  const { data: community } = await supabase.from("communities").select("slug").eq("id", communityId).maybeSingle();
  if (community) revalidatePath(`/communities/${community.slug}`);
}

export async function inviteStudyRoom(formData: FormData): Promise<void> {
  requireSupabase();
  const roomId = String(formData.get("roomId") ?? "");
  const username = String(formData.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!roomId || !/^[a-z0-9_]{3,24}$/.test(username)) {
    redirect("/study?view=rooms&error=Enter+a+valid+student+username.");
  }
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { data: invitee, error: profileError } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (profileError || !invitee) redirect("/study?view=rooms&error=That+student+could+not+be+found.");
  const { error } = await supabase.from("study_room_invitations").insert({
    room_id: roomId,
    user_id: invitee.id,
    invited_by: user.id,
    status: "pending",
  });
  if (error && error.code !== "23505") throw new Error(`Could not invite this student: ${error.message}`);
  revalidatePath("/study");
}

export async function respondToStudyRoomInvitation(formData: FormData): Promise<void> {
  requireSupabase();
  const roomId = String(formData.get("roomId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!["accept", "decline"].includes(decision)) redirect("/study?view=rooms");
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { error } = await supabase.from("study_room_invitations")
    .update({ status: decision === "accept" ? "accepted" : "declined" })
    .eq("room_id", roomId)
    .eq("user_id", user.id)
    .eq("status", "pending");
  if (error) throw new Error(`Could not respond to study room invitation: ${error.message}`);
  revalidatePath("/study");
}
