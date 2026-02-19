import mailchimp from "@mailchimp/mailchimp_marketing";
import { getDb } from "../db/setup.js";

let configured = false;

function ensureConfigured() {
  if (configured) return true;

  const { MAILCHIMP_API_KEY, MAILCHIMP_SERVER_PREFIX } = process.env;

  if (!MAILCHIMP_API_KEY || !MAILCHIMP_SERVER_PREFIX) {
    console.warn("⚠️  Mailchimp not configured — campaigns will be saved as drafts only");
    return false;
  }

  mailchimp.setConfig({
    apiKey: MAILCHIMP_API_KEY,
    server: MAILCHIMP_SERVER_PREFIX,
  });

  configured = true;
  return true;
}

// ──────────────────────────────────────────
// Health check
// ──────────────────────────────────────────
export async function pingMailchimp() {
  if (!ensureConfigured()) return { connected: false, reason: "Not configured" };

  try {
    const response = await mailchimp.ping.get();
    return { connected: true, health: response.health_status };
  } catch (err) {
    return { connected: false, reason: err.message };
  }
}

// ──────────────────────────────────────────
// Get or create audience list
// ──────────────────────────────────────────
export async function getOrCreateList() {
  if (!ensureConfigured()) return null;

  const { MAILCHIMP_LIST_ID } = process.env;

  // If list ID is configured, use it
  if (MAILCHIMP_LIST_ID) {
    try {
      const list = await mailchimp.lists.getList(MAILCHIMP_LIST_ID);
      return {
        id: list.id,
        name: list.name,
        member_count: list.stats.member_count,
      };
    } catch (err) {
      console.error("❌ Configured list not found:", err.message);
    }
  }

  // Otherwise get first list
  try {
    const lists = await mailchimp.lists.getAllLists({ count: 1 });
    if (lists.lists.length > 0) {
      const list = lists.lists[0];
      return {
        id: list.id,
        name: list.name,
        member_count: list.stats.member_count,
      };
    }
  } catch (err) {
    console.error("❌ Could not fetch lists:", err.message);
  }

  // Create a new list
  try {
    const list = await mailchimp.lists.createList({
      name: "The Rocks Bright",
      contact: {
        company: "The Rocks Bright",
        address1: "Bright",
        city: "Bright",
        state: "VIC",
        zip: "3741",
        country: "AU",
      },
      permission_reminder: "You signed up for updates from The Rocks Bright.",
      email_type_option: false,
      campaign_defaults: {
        from_name: "The Rocks Bright",
        from_email: "hello@therocksbright.com.au",
        subject: "",
        language: "en",
      },
    });

    console.log(`✅ Created Mailchimp list: ${list.name} (${list.id})`);
    return {
      id: list.id,
      name: list.name,
      member_count: 0,
    };
  } catch (err) {
    console.error("❌ Could not create list:", err.message);
    return null;
  }
}

// ──────────────────────────────────────────
// Get or create segment/tag for a segment name
// ──────────────────────────────────────────
export async function getOrCreateSegment(listId, segmentName) {
  if (!ensureConfigured()) return null;

  try {
    // Use tags (simpler than saved segments)
    const segments = await mailchimp.lists.listSegments(listId, { count: 100 });

    const existing = segments.segments.find(
      (s) => s.name.toLowerCase() === segmentName.toLowerCase()
    );

    if (existing) {
      return { id: existing.id, name: existing.name, member_count: existing.member_count };
    }

    // Create a tag-based segment
    const newSegment = await mailchimp.lists.createSegment(listId, {
      name: segmentName,
      static_segment: [], // tag-based, members added manually or via import
    });

    console.log(`✅ Created segment: ${segmentName} (${newSegment.id})`);
    return { id: newSegment.id, name: newSegment.name, member_count: 0 };
  } catch (err) {
    console.error(`❌ Segment error for "${segmentName}":`, err.message);
    return null;
  }
}

// ──────────────────────────────────────────
// Create and optionally send a campaign
// ──────────────────────────────────────────
export async function createCampaign(edmId, schedule = "now") {
  const db = getDb();
  const edm = db.prepare("SELECT * FROM edm_drafts WHERE id = ?").get(edmId);

  if (!edm) throw new Error(`EDM ${edmId} not found`);

  const subjects = JSON.parse(edm.subjects);
  const selectedSubject = subjects[edm.selected_subject || 0];

  if (!ensureConfigured()) {
    // Save as "ready to send" without actually creating in Mailchimp
    db.prepare(`
      UPDATE edm_drafts SET status = 'approved', approved_at = datetime('now'), send_schedule = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(schedule, edmId);

    db.prepare("INSERT INTO campaign_log (edm_id, action, details) VALUES (?, 'approved', ?)")
      .run(edmId, JSON.stringify({ schedule, note: "Mailchimp not configured — saved as approved draft" }));

    return {
      success: true,
      mailchimp_configured: false,
      edm_id: edmId,
      message: "Campaign approved and saved. Connect Mailchimp to send.",
    };
  }

  // Get list
  const list = await getOrCreateList();
  if (!list) throw new Error("Could not get Mailchimp list");

  // Get/create segment
  const segment = await getOrCreateSegment(list.id, edm.segment);

  try {
    // Create campaign
    const campaignConfig = {
      type: "regular",
      recipients: {
        list_id: list.id,
        ...(segment ? { segment_opts: { saved_segment_id: segment.id } } : {}),
      },
      settings: {
        subject_line: selectedSubject,
        preview_text: edm.preheader,
        title: `${edm.segment} — ${selectedSubject}`,
        from_name: "The Rocks Bright",
        reply_to: "hello@therocksbright.com.au",
      },
    };

    const campaign = await mailchimp.campaigns.create(campaignConfig);

    // Set content
    await mailchimp.campaigns.setContent(campaign.id, {
      html: edm.html_body,
    });

    // Schedule or send
    let sendResult = { status: "created" };

    if (schedule === "now") {
      await mailchimp.campaigns.send(campaign.id);
      sendResult.status = "sent";
    } else {
      // Schedule for specific time
      const sendTime = getScheduleTime(schedule);
      await mailchimp.campaigns.schedule(campaign.id, {
        schedule_time: sendTime,
      });
      sendResult.status = "scheduled";
      sendResult.scheduled_for = sendTime;
    }

    // Update database
    db.prepare(`
      UPDATE edm_drafts SET 
        status = ?, 
        approved_at = datetime('now'),
        sent_at = ${sendResult.status === "sent" ? "datetime('now')" : "NULL"},
        mailchimp_campaign_id = ?,
        send_schedule = ?,
        audience_size = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      sendResult.status === "sent" ? "sent" : "approved",
      campaign.id,
      schedule,
      segment?.member_count || list.member_count,
      edmId
    );

    // Update signal status
    if (edm.signal_id) {
      db.prepare("UPDATE signals SET status = ?, updated_at = datetime('now') WHERE id = ?")
        .run(sendResult.status === "sent" ? "sent" : "approved", edm.signal_id);
    }

    // Log
    db.prepare("INSERT INTO campaign_log (edm_id, action, details) VALUES (?, ?, ?)")
      .run(edmId, sendResult.status, JSON.stringify({
        campaign_id: campaign.id,
        schedule,
        audience: segment?.member_count || list.member_count,
      }));

    return {
      success: true,
      mailchimp_configured: true,
      campaign_id: campaign.id,
      status: sendResult.status,
      audience_size: segment?.member_count || list.member_count,
      ...sendResult,
    };
  } catch (err) {
    console.error("❌ Mailchimp campaign error:", err.message);

    db.prepare("INSERT INTO campaign_log (edm_id, action, details) VALUES (?, 'failed', ?)")
      .run(edmId, JSON.stringify({ error: err.message }));

    throw err;
  }
}

function getScheduleTime(schedule) {
  const now = new Date();

  if (schedule === "sunday_7pm") {
    const sunday = new Date(now);
    sunday.setDate(now.getDate() + ((7 - now.getDay()) % 7 || 7));
    sunday.setHours(8, 0, 0, 0); // 7pm AEDT = 8am UTC
    return sunday.toISOString();
  }

  if (schedule === "monday_730am") {
    const monday = new Date(now);
    monday.setDate(now.getDate() + ((1 + 7 - now.getDay()) % 7 || 7));
    monday.setHours(20, 30, 0, 0); // 7:30am AEDT (next day) = 8:30pm UTC (prev day)
    return monday.toISOString();
  }

  // Default: 1 hour from now
  return new Date(Date.now() + 60 * 60 * 1000).toISOString();
}

// ──────────────────────────────────────────
// Reject a campaign
// ──────────────────────────────────────────
export function rejectCampaign(edmId) {
  const db = getDb();

  db.prepare("UPDATE edm_drafts SET status = 'rejected', rejected_at = datetime('now'), updated_at = datetime('now') WHERE id = ?")
    .run(edmId);

  const edm = db.prepare("SELECT signal_id FROM edm_drafts WHERE id = ?").get(edmId);
  if (edm?.signal_id) {
    db.prepare("UPDATE signals SET status = 'rejected', updated_at = datetime('now') WHERE id = ?")
      .run(edm.signal_id);
  }

  db.prepare("INSERT INTO campaign_log (edm_id, action, details) VALUES (?, 'rejected', '{}')")
    .run(edmId);

  return { success: true };
}

export default { pingMailchimp, getOrCreateList, createCampaign, rejectCampaign };
