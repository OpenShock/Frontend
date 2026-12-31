<!-- Marks something that is going on right now. -->
<span class="dot bg-success inline-block size-2 shrink-0 rounded-full" aria-hidden="true"></span>

<style>
  @media (prefers-reduced-motion: no-preference) {
    .dot {
      animation: breathe 3s ease-in-out infinite;
    }
  }

  @keyframes breathe {
    0%,
    100% {
      opacity: 0.35;
      transform: scale(0.8);
    }
    50% {
      opacity: 1;
      transform: scale(1.15);
    }
  }
</style>
