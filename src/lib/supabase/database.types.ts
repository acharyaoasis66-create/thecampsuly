export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      app_roles: {
        Row: {
          created_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      bookmarks: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookmarks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_mentions: {
        Row: {
          comment_id: string
          created_at: string
          mentioned_by: string
          mentioned_user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          mentioned_by: string
          mentioned_user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          mentioned_by?: string
          mentioned_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_mentions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_mentions_mentioned_by_fkey"
            columns: ["mentioned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_mentions_mentioned_user_id_fkey"
            columns: ["mentioned_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comments: {
        Row: {
          author_id: string
          content: string
          created_at: string
          id: string
          parent_id: string | null
          post_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          content: string
          created_at?: string
          id?: string
          parent_id?: string | null
          post_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          id?: string
          parent_id?: string | null
          post_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_parent_id_fkey"
            columns: ["post_id", "parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["post_id", "id"]
          },
        ]
      }
      comment_reactions: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_reactions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comment_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          followed_id: string
          follower_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          followed_id: string
          follower_id: string
          status?: string
        }
        Update: {
          created_at?: string
          followed_id?: string
          follower_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_followed_id_fkey"
            columns: ["followed_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      institutions: {
        Row: {
          created_at: string
          email_domains: string[]
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_domains?: string[]
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          email_domains?: string[]
          id?: string
          name?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string
          comment_id: string | null
          created_at: string
          id: string
          is_read: boolean
          message_id: string | null
          notification_type: string
          post_id: string | null
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          comment_id?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          message_id?: string | null
          notification_type: string
          post_id?: string | null
          recipient_id: string
        }
        Update: {
          actor_id?: string
          comment_id?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          message_id?: string | null
          notification_type?: string
          post_id?: string | null
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      poll_options: {
        Row: {
          id: string
          option_text: string
          poll_id: string
          position: number
          vote_count: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          option_text: string
          poll_id: string
          position: number
          vote_count?: number
        }
        Update: {
          id?: string
          option_text?: string
          poll_id?: string
          position?: number
          vote_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "poll_options_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["post_id"]
          },
        ]
      }
      poll_votes: {
        Row: {
          created_at: string
          option_id: string
          poll_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          option_id: string
          poll_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          option_id?: string
          poll_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "poll_votes_option_id_fkey"
            columns: ["option_id"]
            isOneToOne: false
            referencedRelation: "poll_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey"
            columns: ["poll_id"]
            isOneToOne: false
            referencedRelation: "polls"
            referencedColumns: ["post_id"]
          },
          {
            foreignKeyName: "poll_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      polls: {
        Row: {
          closes_at: string | null
          created_at: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          closes_at?: string | null
          created_at?: string
          post_id: string
        }
        Update: {
          closes_at?: string | null
          created_at?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "polls_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: true
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_media: {
        Row: {
          alt_text: string | null
          author_id: string
          created_at: string
          id: string
          post_id: string
          sort_order: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          author_id: string
          created_at?: string
          id?: string
          post_id: string
          sort_order?: number
          storage_path: string
        }
        Update: {
          alt_text?: string | null
          author_id?: string
          created_at?: string
          id?: string
          post_id?: string
          sort_order?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_media_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_mentions: {
        Row: {
          created_at: string
          mentioned_by: string
          mentioned_user_id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          mentioned_by: string
          mentioned_user_id: string
          post_id: string
        }
        Update: {
          created_at?: string
          mentioned_by?: string
          mentioned_user_id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_mentions_mentioned_by_fkey"
            columns: ["mentioned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_mentions_mentioned_user_id_fkey"
            columns: ["mentioned_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_mentions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reactions: {
        Row: {
          created_at: string
          post_id: string
          reaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          reaction_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          reaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_topics: {
        Row: {
          created_at: string
          post_id: string
          topic: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          topic: string
        }
        Update: {
          created_at?: string
          post_id?: string
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_topics_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          audience: string
          author_id: string
          community_id: string | null
          comment_count: number
          content: string
          created_at: string
          id: string
          is_announcement: boolean
          is_pinned: boolean
          link_url: string | null
          post_type: string
          reaction_count: number
          repost_count: number
          search_document: unknown
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          author_id: string
          community_id?: string | null
          comment_count?: number
          content?: string
          created_at?: string
          id?: string
          is_announcement?: boolean
          is_pinned?: boolean
          link_url?: string | null
          post_type: string
          reaction_count?: number
          repost_count?: number
          search_document?: never
          updated_at?: string
        }
        Update: {
          audience?: string
          author_id?: string
          community_id?: string | null
          comment_count?: number
          content?: string
          created_at?: string
          id?: string
          is_announcement?: boolean
          is_pinned?: boolean
          link_url?: string | null
          post_type?: string
          reaction_count?: number
          repost_count?: number
          search_document?: never
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          course: string | null
          cover_url: string | null
          created_at: string
          followers_count: number
          following_count: number
          full_name: string
          graduation_year: number | null
          id: string
          institution_id: string | null
          institution_name: string | null
          interests: string[]
          is_public: boolean
          search_document: unknown
          skills: string[]
          updated_at: string
          username: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          course?: string | null
          cover_url?: string | null
          created_at?: string
          followers_count?: number
          following_count?: number
          full_name: string
          graduation_year?: number | null
          id: string
          institution_id?: string | null
          institution_name?: string | null
          interests?: string[]
          is_public?: boolean
          search_document?: never
          skills?: string[]
          updated_at?: string
          username: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          course?: string | null
          cover_url?: string | null
          created_at?: string
          followers_count?: number
          following_count?: number
          full_name?: string
          graduation_year?: number | null
          id?: string
          institution_id?: string | null
          institution_name?: string | null
          interests?: string[]
          is_public?: boolean
          search_document?: never
          skills?: string[]
          updated_at?: string
          username?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: { id: string; owner_id: string; name: string; slug: string; description: string; rules: string; category: string; banner_url: string | null; visibility: string; member_count: number; created_at: string; updated_at: string }
        Insert: { id?: string; owner_id: string; name: string; slug: string; description: string; rules?: string; category: string; banner_url?: string | null; visibility?: string; member_count?: number; created_at?: string; updated_at?: string }
        Update: { id?: string; owner_id?: string; name?: string; slug?: string; description?: string; rules?: string; category?: string; banner_url?: string | null; visibility?: string; member_count?: number; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      community_memberships: {
        Row: { community_id: string; user_id: string; role: string; status: string; created_at: string }
        Insert: { community_id: string; user_id: string; role?: string; status?: string; created_at?: string }
        Update: { community_id?: string; user_id?: string; role?: string; status?: string; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      study_rooms: {
        Row: { id: string; host_id: string; title: string; subject: string; description: string; objective: string | null; visibility: string; status: string; scheduled_at: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; host_id: string; title: string; subject: string; description?: string; objective?: string | null; visibility?: string; status?: string; scheduled_at?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; host_id?: string; title?: string; subject?: string; description?: string; objective?: string | null; visibility?: string; status?: string; scheduled_at?: string | null; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      study_room_participants: {
        Row: { room_id: string; user_id: string; role: string; joined_at: string }
        Insert: { room_id: string; user_id: string; role?: string; joined_at?: string }
        Update: { room_id?: string; user_id?: string; role?: string; joined_at?: string }
        ComputedFields: never
        Relationships: []
      }
      study_room_invitations: {
        Row: { room_id: string; user_id: string; invited_by: string; status: string; created_at: string }
        Insert: { room_id: string; user_id: string; invited_by: string; status?: string; created_at?: string }
        Update: { room_id?: string; user_id?: string; invited_by?: string; status?: string; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      academic_questions: {
        Row: { id: string; author_id: string; title: string; body: string; subject: string; tags: string[]; status: string; accepted_answer_id: string | null; answer_count: number; search_document: unknown; created_at: string; updated_at: string }
        Insert: { id?: string; author_id: string; title: string; body: string; subject: string; tags?: string[]; status?: string; accepted_answer_id?: string | null; answer_count?: number; search_document?: never; created_at?: string; updated_at?: string }
        Update: { id?: string; author_id?: string; title?: string; body?: string; subject?: string; tags?: string[]; status?: string; accepted_answer_id?: string | null; answer_count?: number; search_document?: never; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      academic_answers: {
        Row: { id: string; question_id: string; author_id: string; body: string; vote_count: number; created_at: string; updated_at: string }
        Insert: { id?: string; question_id: string; author_id: string; body: string; vote_count?: number; created_at?: string; updated_at?: string }
        Update: { id?: string; question_id?: string; author_id?: string; body?: string; vote_count?: number; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      academic_answer_votes: {
        Row: { answer_id: string; user_id: string; created_at: string }
        Insert: { answer_id: string; user_id: string; created_at?: string }
        Update: { answer_id?: string; user_id?: string; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      study_resources: {
        Row: { id: string; author_id: string; title: string; description: string; subject: string; resource_type: string; external_url: string | null; storage_path: string | null; attribution: string | null; search_document: unknown; created_at: string }
        Insert: { id?: string; author_id: string; title: string; description?: string; subject: string; resource_type: string; external_url?: string | null; storage_path?: string | null; attribution?: string | null; search_document?: never; created_at?: string }
        Update: { id?: string; author_id?: string; title?: string; description?: string; subject?: string; resource_type?: string; external_url?: string | null; storage_path?: string | null; attribution?: string | null; search_document?: never; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      study_resource_bookmarks: {
        Row: { resource_id: string; user_id: string; created_at: string }
        Insert: { resource_id: string; user_id: string; created_at?: string }
        Update: { resource_id?: string; user_id?: string; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      opportunity_publishers: {
        Row: { id: string; user_id: string; organization_name: string; verification_status: string; reviewed_at: string | null; created_at: string }
        Insert: { id?: string; user_id: string; organization_name: string; verification_status?: string; reviewed_at?: string | null; created_at?: string }
        Update: { id?: string; user_id?: string; organization_name?: string; verification_status?: string; reviewed_at?: string | null; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      opportunities: {
        Row: { id: string; publisher_id: string; title: string; organization: string; description: string; category: string; eligibility: string; required_skills: string[]; location: string | null; remote_status: string; application_url: string | null; deadline_at: string | null; published_at: string | null; approval_status: string; search_document: unknown; created_at: string; updated_at: string }
        Insert: { id?: string; publisher_id: string; title: string; organization: string; description: string; category: string; eligibility?: string; required_skills?: string[]; location?: string | null; remote_status?: string; application_url?: string | null; deadline_at?: string | null; published_at?: string | null; approval_status?: string; search_document?: never; created_at?: string; updated_at?: string }
        Update: { id?: string; publisher_id?: string; title?: string; organization?: string; description?: string; category?: string; eligibility?: string; required_skills?: string[]; location?: string | null; remote_status?: string; application_url?: string | null; deadline_at?: string | null; published_at?: string | null; approval_status?: string; search_document?: never; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      saved_opportunities: {
        Row: { opportunity_id: string; user_id: string; created_at: string }
        Insert: { opportunity_id: string; user_id: string; created_at?: string }
        Update: { opportunity_id?: string; user_id?: string; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      application_tracking: {
        Row: { opportunity_id: string; user_id: string; status: string; notes: string | null; applied_at: string | null; updated_at: string }
        Insert: { opportunity_id: string; user_id: string; status?: string; notes?: string | null; applied_at?: string | null; updated_at?: string }
        Update: { opportunity_id?: string; user_id?: string; status?: string; notes?: string | null; applied_at?: string | null; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      conversations: {
        Row: { id: string; conversation_type: string; created_by: string; title: string | null; direct_user_one: string | null; direct_user_two: string | null; created_at: string; updated_at: string }
        Insert: { id?: string; conversation_type: string; created_by: string; title?: string | null; direct_user_one?: string | null; direct_user_two?: string | null; created_at?: string; updated_at?: string }
        Update: { id?: string; conversation_type?: string; created_by?: string; title?: string | null; direct_user_one?: string | null; direct_user_two?: string | null; created_at?: string; updated_at?: string }
        ComputedFields: never
        Relationships: []
      }
      conversation_members: {
        Row: { conversation_id: string; user_id: string; role: string; is_pinned: boolean; last_read_at: string | null; joined_at: string }
        Insert: { conversation_id: string; user_id: string; role?: string; is_pinned?: boolean; last_read_at?: string | null; joined_at?: string }
        Update: { conversation_id?: string; user_id?: string; role?: string; is_pinned?: boolean; last_read_at?: string | null; joined_at?: string }
        ComputedFields: never
        Relationships: []
      }
      messages: {
        Row: { id: string; conversation_id: string; sender_id: string; content: string; created_at: string }
        Insert: { id?: string; conversation_id: string; sender_id: string; content: string; created_at?: string }
        Update: { id?: string; conversation_id?: string; sender_id?: string; content?: string; created_at?: string }
        ComputedFields: never
        Relationships: []
      }
      reports: {
        Row: {
          comment_id: string | null
          created_at: string
          details: string | null
          id: string
          post_id: string | null
          reason: string
          reported_user_id: string | null
          reporter_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          comment_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          post_id?: string | null
          reason: string
          reported_user_id?: string | null
          reporter_id: string
          status?: string
        }
        Update: {
          comment_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          post_id?: string | null
          reason?: string
          reported_user_id?: string | null
          reporter_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reported_user_id_fkey"
            columns: ["reported_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reposts: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reposts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reposts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_verifications: {
        Row: {
          created_at: string
          id: string
          institution_id: string | null
          method: string
          reviewed_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          institution_id?: string | null
          method: string
          reviewed_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          institution_id?: string | null
          method?: string
          reviewed_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_verifications_institution_id_fkey"
            columns: ["institution_id"]
            isOneToOne: false
            referencedRelation: "institutions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_view_community: {
        Args: { p_community_id: string }
        Returns: boolean
      }
      can_view_study_room: {
        Args: { p_room_id: string }
        Returns: boolean
      }
      can_view_post: {
        Args: { p_audience: string; p_author_id: string }
        Returns: boolean
      }
      create_group_conversation: {
        Args: { p_member_ids?: string[]; p_title: string }
        Returns: string
      }
      is_study_room_host: {
        Args: { p_room_id: string }
        Returns: boolean
      }
      set_community_moderator: {
        Args: { p_community_id: string; p_user_id: string; p_is_moderator: boolean }
        Returns: undefined
      }
      set_community_post_pinned: {
        Args: { p_community_id: string; p_post_id: string; p_is_pinned: boolean }
        Returns: undefined
      }
      get_or_create_direct_conversation: {
        Args: { p_user_id: string }
        Returns: string
      }
      invite_conversation_members: {
        Args: { p_conversation_id: string; p_user_ids: string[] }
        Returns: undefined
      }
      get_unread_message_counts: {
        Args: Record<PropertyKey, never>
        Returns: { conversation_id: string; unread_count: number }[]
      }
      is_conversation_admin: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      is_conversation_member: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      is_profile_public: {
        Args: { p_profile_id: string }
        Returns: boolean
      }
      is_community_moderator: {
        Args: { p_community_id: string }
        Returns: boolean
      }
      create_social_comment: {
        Args: {
          p_content: string
          p_mentions?: string[]
          p_parent_id?: string
          p_post_id: string
        }
        Returns: string
      }
      create_social_post: {
        Args: {
          p_audience?: string
          p_content: string
          p_link_url?: string
          p_media_paths?: string[]
          p_mentions?: string[]
          p_poll_options?: string[]
          p_post_type: string
          p_topics?: string[]
        }
        Returns: string
      }
      get_feed_posts: {
        Args: {
          p_author_id?: string
          p_limit?: number
          p_mode?: string
          p_offset?: number
        }
        Returns: {
          audience: string
          author_avatar_url: string
          author_full_name: string
          author_id: string
          author_institution_name: string
          author_username: string
          comment_count: number
          content: string
          created_at: string
          id: string
          is_bookmarked: boolean
          is_reposted: boolean
          link_url: string
          media: Json
          my_reaction: string
          poll: Json
          post_type: string
          reaction_count: number
          relevance: number
          repost_count: number
          topics: string[]
          updated_at: string
        }[]
      }
      get_post_comments: {
        Args: { p_post_id: string }
        Returns: {
          author_avatar_url: string
          author_full_name: string
          author_id: string
          author_username: string
          content: string
          created_at: string
          id: string
          parent_id: string | null
          post_id: string
        }[]
      }
      get_post_reaction_summary: {
        Args: { p_post_ids: string[] }
        Returns: {
          post_id: string
          reaction_count: number
          reaction_type: string
        }[]
      }
      get_post_comment_reaction_summary: {
        Args: { p_post_id: string }
        Returns: {
          comment_id: string
          reaction_count: number
          viewer_reacted: boolean
        }[]
      }
      get_profile_connections: {
        Args: {
          p_direction: string
          p_limit?: number
          p_offset?: number
          p_profile_id: string
        }
        Returns: {
          avatar_url: string
          full_name: string
          id: string
          institution_name: string
          username: string
        }[]
      }
      get_trending_topics: {
        Args: { p_limit?: number }
        Returns: {
          latest_post_at: string
          posts_count: number
          topic: string
        }[]
      }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      mark_notifications_read: {
        Args: { p_notification_ids: string[] }
        Returns: number
      }
      mark_conversation_messages_read: {
        Args: { p_conversation_id: string }
        Returns: number
      }
      remove_social_post: { Args: { p_post_id: string }; Returns: string[] }
      vote_in_poll: {
        Args: { p_option_id: string; p_poll_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
