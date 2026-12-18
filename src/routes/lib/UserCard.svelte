<script lang="ts">
  import { AvatarMarble } from "svelte-boring-avatars"
  import type { PageData } from "../$types"

  const { user }: { user: PageData["items"][number] } = $props()
  const colors = ["#ff3e00", "#ffae6b", "#ffdc72", "#08b7aa", "#3474ed", "#7848db", "#fa76bc"]
</script>

<article>
  <div class="avatar" aria-hidden="true">
    <AvatarMarble name={String(user.id)} size={72} {colors} />
  </div>
  <p>{user.body}</p>
  <span>#{user.id}</span>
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
</style>
