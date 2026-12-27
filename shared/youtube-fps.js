const getFps = () => {
  const formats = getPlayer().getPlayerResponse()?.streamingData?.adaptiveFormats ?? [];
  return formats.find(format => format.height === getVideo().videoHeight)?.fps ?? 30;
};
