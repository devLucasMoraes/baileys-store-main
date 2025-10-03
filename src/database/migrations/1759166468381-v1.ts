import { MigrationInterface, QueryRunner } from "typeorm";

export class V11759166468381 implements MigrationInterface {
    name = 'V11759166468381'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "chats" ("pkId" BIGSERIAL NOT NULL, "sessionId" character varying(255) NOT NULL, "id" character varying(255) NOT NULL, "archived" boolean, "contactPrimaryIdentityKey" bytea, "conversationTimestamp" bigint, "createdAt" bigint, "createdBy" character varying(255), "disappearingMode" json, "displayName" character varying(255), "endOfHistoryTransfer" boolean, "endOfHistoryTransferType" bigint, "ephemeralExpiration" bigint, "ephemeralSettingTimestamp" bigint, "isDefaultSubgroup" boolean, "isParentGroup" boolean, "lastMsgTimestamp" bigint, "lidJid" character varying(255), "markedAsUnread" boolean, "mediaVisibility" bigint, "messages" json, "muteEndTime" bigint, "name" character varying(255), "newJid" character varying(255), "notSpam" boolean, "oldJid" character varying(255), "pHash" character varying(255), "parentGroupId" character varying(255), "participant" json, "pinned" bigint, "pnJid" character varying(255), "pnhDuplicateLidThread" boolean, "readOnly" boolean, "shareOwnPn" boolean, "support" boolean, "suspended" boolean, "tcToken" bytea, "tcTokenSenderTimestamp" bigint, "tcTokenTimestamp" bigint, "terminated" boolean, "unreadCount" bigint, "unreadMentionCount" bigint, "wallpaper" json, "lastMessageRecvTimestamp" bigint, CONSTRAINT "unique_id_per_session_id_chat" UNIQUE ("sessionId", "id"), CONSTRAINT "PK_2a829f139e83d41be6935a85eb3" PRIMARY KEY ("pkId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_100bd72008fc3f4bce841b7caf" ON "chats" ("sessionId") `);
        await queryRunner.query(`CREATE TABLE "contacts" ("pkId" BIGSERIAL NOT NULL, "sessionId" character varying(255) NOT NULL, "id" character varying(255) NOT NULL, "name" character varying(255), "notify" character varying(255), "verifiedName" character varying(255), "imgUrl" character varying(255), "status" character varying(255), CONSTRAINT "unique_id_per_session_id_contact" UNIQUE ("sessionId", "id"), CONSTRAINT "PK_3563730a2f6ec5b6837d1ed468c" PRIMARY KEY ("pkId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_083adec3b4b9706c4b19c94dc0" ON "contacts" ("sessionId") `);
        await queryRunner.query(`CREATE TABLE "messages" ("pkId" BIGSERIAL NOT NULL, "sessionId" character varying(255) NOT NULL, "remoteJid" character varying(255) NOT NULL, "id" character varying(255) NOT NULL, "agentId" character varying(255), "bizPrivacyStatus" bigint, "broadcast" boolean, "clearMedia" boolean, "duration" bigint, "ephemeralDuration" bigint, "ephemeralOffToOn" boolean, "ephemeralOutOfSync" boolean, "ephemeralStartTimestamp" bigint, "finalLiveLocation" json, "futureproofData" bytea, "ignore" boolean, "keepInChat" json, "key" json NOT NULL, "labels" json, "mediaCiphertextSha256" bytea, "mediaData" json, "message" json, "messageC2STimestamp" bigint, "messageSecret" bytea, "messageStubParameters" json, "messageStubType" bigint, "messageTimestamp" bigint, "multicast" boolean, "originalSelfAuthorUserJidString" character varying(255), "participant" character varying(255), "paymentInfo" json, "photoChange" json, "pollAdditionalMetadata" json, "pollUpdates" json, "pushName" character varying(255), "quotedPaymentInfo" json, "quotedStickerData" json, "reactions" json, "revokeMessageTimestamp" bigint, "starred" boolean, "status" bigint, "statusAlreadyViewed" boolean, "statusPsa" json, "urlNumber" boolean, "urlText" boolean, "userReceipt" json, "verifiedBizName" character varying(255), CONSTRAINT "unique_message_key_per_session_id" UNIQUE ("sessionId", "remoteJid", "id"), CONSTRAINT "PK_dd4a1d3762e2ff2ea556c583019" PRIMARY KEY ("pkId"))`);
        await queryRunner.query(`CREATE INDEX "IDX_066163c46cda7e8187f96bc87a" ON "messages" ("sessionId") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_066163c46cda7e8187f96bc87a"`);
        await queryRunner.query(`DROP TABLE "messages"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_083adec3b4b9706c4b19c94dc0"`);
        await queryRunner.query(`DROP TABLE "contacts"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_100bd72008fc3f4bce841b7caf"`);
        await queryRunner.query(`DROP TABLE "chats"`);
    }

}
