<script lang="ts">
  import type { PageData } from "../$types"

  const { user }: { user: PageData["items"][number] } = $props()
</script>

<div class="container">
  <div class="avatar" aria-hidden="true" style:--hue={user.id * 137.5}></div>
  <div class="content">
    {user.body}
  </div>
  <div class="counter">
    {user.id}
  </div>
</div>

<style>
  .container {
    display: flex;
    width: 100%;
    position: relative;
    align-items: center;
    gap: 1rem;
    border-radius: 0.5rem;
    background-color: #ddd;
    padding: 1rem;
    margin-bottom: 1rem;

    .content {
      margin-right: 2rem;
      text-overflow: ellipsis;
      overflow: hidden;
      -webkit-box-orient: vertical;
      line-clamp: 3;
      -webkit-line-clamp: 3;
      display: -webkit-box;
    }
    .counter {
      position: absolute;
      top: 0;
      right: 0;
      padding: 0.75rem;
      background-color: #fff;
      border-radius: 0 0.5rem 0 0.5rem;
    }
    .avatar {
      flex-shrink: 0;
      background: repeating-conic-gradient(
          hsl(var(--hue) 50% 43%) 0 25%,
          hsl(var(--hue) 60% 75%) 25% 50%
        )
        0 0 / 24px 24px;
      width: 96px;
      height: 96px;
      border-radius: 50%;
      margin: 1rem;
    }
  }
  @media (max-width: 768px) {
    .container .avatar {
      width: 64px;
      height: 64px;
      margin: 0.5rem;
    }
  }
</style>
