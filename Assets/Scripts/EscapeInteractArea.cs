using System.Collections;
using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

/// <summary>
/// interactArea(트리거)에 붙이는 스크립트.
/// 1. "Player" 태그 캐릭터가 영역에 들어오면 E키 안내(promptObject)가 활성화된다.
/// 2. 영역 안에서 E를 누르면 금색 봉들(barsRoot의 자식들)이 아래로 내려가 탈출할 수 있게 된다.
/// </summary>
[RequireComponent(typeof(Collider))]
public class EscapeInteractArea : MonoBehaviour
{
    [Header("상호작용")]
    [Tooltip("플레이어가 영역 안에 있을 때 보여줄 E키 오브젝트(UI 또는 3D 키 모델)")]
    public GameObject promptObject;

    [Tooltip("플레이어 태그")]
    public string playerTag = "Player";

    [Header("금색 봉")]
    [Tooltip("금색 봉들을 자식으로 가진 부모 오브젝트")]
    public Transform barsRoot;

    [Tooltip("봉이 내려갈 거리(m). 봉 높이보다 크게 설정")]
    public float lowerDistance = 5f;

    [Tooltip("내려가는 데 걸리는 시간(초)")]
    public float lowerDuration = 2f;

    [Tooltip("다 내려간 뒤 봉을 비활성화할지 (바닥 아래로 튀어나오는 것 방지)")]
    public bool hideBarsWhenDone = true;

    private bool _playerInside;
    private bool _activated;

    private void Reset()
    {
        // 컴포넌트를 처음 붙일 때 콜라이더를 트리거로 설정
        GetComponent<Collider>().isTrigger = true;
    }

    private void Start()
    {
        if (promptObject != null) promptObject.SetActive(false);
    }

    private void OnTriggerEnter(Collider other)
    {
        if (_activated || !other.CompareTag(playerTag)) return;
        _playerInside = true;
        if (promptObject != null) promptObject.SetActive(true);
    }

    private void OnTriggerExit(Collider other)
    {
        if (!other.CompareTag(playerTag)) return;
        _playerInside = false;
        if (promptObject != null) promptObject.SetActive(false);
    }

    private void Update()
    {
        if (!_playerInside || _activated) return;

        if (InteractPressed())
        {
            _activated = true;
            if (promptObject != null) promptObject.SetActive(false);
            if (barsRoot != null) StartCoroutine(LowerBars());
            else Debug.LogWarning($"{name}: barsRoot가 지정되지 않았습니다.", this);
        }
    }

    private static bool InteractPressed()
    {
#if ENABLE_INPUT_SYSTEM
        return Keyboard.current != null && Keyboard.current.eKey.wasPressedThisFrame;
#else
        return Input.GetKeyDown(KeyCode.E);
#endif
    }

    private IEnumerator LowerBars()
    {
        Vector3 start = barsRoot.position;
        Vector3 end = start + Vector3.down * lowerDistance;

        float t = 0f;
        while (t < 1f)
        {
            t += Time.deltaTime / Mathf.Max(lowerDuration, 0.01f);
            barsRoot.position = Vector3.Lerp(start, end, Mathf.SmoothStep(0f, 1f, t));
            yield return null;
        }

        if (hideBarsWhenDone) barsRoot.gameObject.SetActive(false);
    }
}
