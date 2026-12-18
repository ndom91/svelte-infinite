<script module lang="ts">
  const colors = ["#ff3e00", "#ffae6b", "#ffdc72", "#08b7aa", "#3474ed", "#7848db", "#fa76bc"]
</script>

<script lang="ts">
  import { AvatarMarble } from "svelte-boring-avatars"
  import type { PageData } from "../$types"

  const { user, chat, cards }: { user: PageData["items"][number]; chat: boolean; cards: boolean } =
    $props()
</script>

<article class:chat class:cards class:outgoing={chat && user.id % 2 === 0}>
  <div class="avatar" aria-hidden="true">
    <AvatarMarble name={String(user.id)} size={72} {colors} />
  </div>
  <p>{chat ? user.body.split(".")[0] + "." : user.body}</p>
  {#if !chat}<span>#{user.id}</span>{/if}
</article>

<style>
  article {
    display: flex;
    align-items: center;
    gap: clamp(1rem, 3vw, 1.75rem);
    padding: 1.75rem var(--gutter);
    border-bottom: 1px solid #e8e7ea;
  }

  .avatar {
    flex: none;
    width: 4.5rem;
  }

  .avatar :global(svg) {
    height: auto;
  }

  p {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    line-height: 1.6;
    font-size: 1.0625rem;
  }

  span {
    margin-left: auto;
    color: #6a6770;
    font:
      0.875rem ui-monospace,
      monospace;
  }

  @media (max-width: 35rem) {
    article {
      padding-block: 1.25rem;
      gap: 0.75rem;
    }

    .avatar {
      width: 3rem;
    }

    p {
      font-size: 1rem;
      line-height: 1.5;
    }
  }

  .chat {
    gap: 0.75rem;
    padding-block: 0.5rem;
    border: 0;
  }
  .chat .avatar {
    width: 2.5rem;
  }
  .chat p {
    max-width: 70%;
    background: #f3f3f5;
    border-radius: 1rem 1rem 1rem 0.25rem;
    padding: 0.625rem 1rem;
    font-size: 1rem;
  }
  .chat.outgoing {
    flex-direction: row-reverse;
  }
  .chat.outgoing p {
    background: #fff0e9;
    border-radius: 1rem 1rem 0.25rem 1rem;
  }

  .cards {
    flex-direction: column;
    align-items: flex-start;
    gap: 1rem;
    width: min(17rem, 72vw);
    padding: 1.5rem;
    margin-right: 1rem;
    border: 1px solid #e8e7ea;
    border-radius: 1rem;
    position: relative;
  }
  .cards span {
    position: absolute;
    top: 1.5rem;
    right: 1.5rem;
  }
  .cards p {
    -webkit-line-clamp: 6;
    line-clamp: 6;
  }
</style>
